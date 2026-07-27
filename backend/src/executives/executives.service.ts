import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PermissionsService } from '../auth/permissions.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CreateExecutiveDto } from './dto/create-executive.dto';
import { UpdateExecutiveDto } from './dto/update-executive.dto';
import { UpdateMySocialsDto } from './dto/update-my-socials.dto';

@Injectable()
export class ExecutivesService {
  private readonly logger = new Logger(ExecutivesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly permissions: PermissionsService,
  ) {}

  // --- SMART HELPER: Resolves an executive via their student ID ---
  // Members now keep a full term history, so prefer the current term and
  // fall back to the most recent one. Also accepts the term row's own id,
  // which is the only way to address one specific PAST term of a member
  // who has held several.
  private async getExecutiveByIdentifier(identifier: string) {
    // Student identifiers match case-insensitively (the Excel import only
    // trims, so stored casing isn't guaranteed); the term-row id arm stays
    // exact — it's a UUID.
    const cleanIdentifier = identifier.trim();
    const executive = await this.prisma.executive.findFirst({
      where: {
        OR: [
          { id: identifier },
          {
            member: {
              OR: [
                {
                  indexNumber: { equals: cleanIdentifier, mode: 'insensitive' },
                },
                {
                  referenceNumber: {
                    equals: cleanIdentifier,
                    mode: 'insensitive',
                  },
                },
              ],
            },
          },
        ],
      },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      include: {
        member: true, // Return member details alongside executive details
        position: true,
      },
    });

    if (!executive) {
      throw new NotFoundException(
        `No executive record found for student with identifier: ${identifier}`,
      );
    }

    return executive;
  }

  // `executives.appoint` lets a position (e.g. President) manage
  // appointments, but terms in positions that THEMSELVES grant appointment
  // power stay staff-only — otherwise a president could mint or unseat other
  // appointers. Admin/patron pass; everyone else (including an undefined
  // actor) is refused.
  private assertActorMayTouchPosition(
    actor: AuthUser | undefined,
    position: { title: string; permissions: string[] },
  ) {
    const isStaff =
      actor?.role === UserRole.ADMIN || actor?.role === UserRole.PATRON;
    if (!isStaff && position.permissions.includes('executives.appoint')) {
      throw new ForbiddenException(
        `Only an admin or patron can change who holds ${position.title} — that position carries appointment power.`,
      );
    }
  }

  async create(dto: CreateExecutiveDto, actor?: AuthUser, req?: Request) {
    // 1. Resolve the member (identifier casing shouldn't matter)
    const memberIdentifier = dto.memberIdentifier.trim();
    const member = await this.prisma.member.findFirst({
      where: {
        OR: [
          { indexNumber: { equals: memberIdentifier, mode: 'insensitive' } },
          {
            referenceNumber: { equals: memberIdentifier, mode: 'insensitive' },
          },
        ],
      },
    });

    if (!member) {
      throw new NotFoundException(
        `Member with identifier ${dto.memberIdentifier} not found.`,
      );
    }

    const position = await this.prisma.position.findUnique({
      where: { id: dto.positionId },
      select: { title: true, permissions: true },
    });

    if (!position) {
      throw new NotFoundException(`Position not found.`);
    }

    this.assertActorMayTouchPosition(actor, position);

    // 2. Past terms and concurrent positions are both legitimate (handovers,
    // acting roles during a vacancy) — only a duplicate *current* term in the
    // same position is a conflict.
    const existing = await this.prisma.executive.findFirst({
      where: {
        memberId: member.id,
        positionId: dto.positionId,
        isCurrent: true,
      },
    });

    if (existing) {
      throw new ConflictException(
        `This member already holds a current term in this position.`,
      );
    }

    // 3. Extract the identifier out of the DTO so Prisma doesn't trip on it.
    // Dates arrive as ISO strings (sometimes date-only, which Prisma 7
    // rejects for DateTime) — normalize to Date objects.
    // New terms belong to the administration of the currently active
    // academic year (if one is set) so the public archive can group them.
    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isActive: true },
      select: { id: true },
    });

    const executive = await this.prisma.executive.create({
      data: {
        positionId: dto.positionId,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        isCurrent: dto.isCurrent,
        linkedinUrl: dto.linkedinUrl ?? null,
        xUrl: dto.xUrl ?? null,
        memberId: member.id,
        academicYearId: activeYear?.id,
      },
      include: { member: true, position: true },
    });

    this.logger.log(
      `Executive role created for member ${member.indexNumber || member.referenceNumber}`,
    );

    // Appointment changes who holds which permissions — drop cached
    // resolutions so it takes effect on the appointee's next request.
    this.permissions.invalidate();

    void this.auditLogs
      .createLog(
        'CREATE',
        'EXECUTIVE',
        actor,
        executive.id,
        `Appointed ${member.firstName} ${member.lastName} as ${executive.position.title}`,
        { after: executive },
        req,
      )
      .catch((err: unknown) =>
        this.logger.error('Audit Log failed', String(err)),
      );

    return executive;
  }

  findAll(current?: boolean, year?: string) {
    return this.prisma.executive.findMany({
      where: {
        ...(current ? { isCurrent: true } : {}),
        ...(year ? { academicYear: { name: year } } : {}),
      },
      include: { member: true, position: true },
      orderBy: { startDate: 'asc' },
    });
  }

  // Academic years that have at least one executive term attached — drives
  // the year selector on the public executives page.
  async findYearsWithExecutives() {
    const years = await this.prisma.academicYear.findMany({
      where: { executives: { some: {} } },
      orderBy: { name: 'desc' },
      select: { name: true, isActive: true },
    });
    return years;
  }

  // --- REFACTORED: Use the smart lookup ---
  async findOne(identifier: string) {
    return this.getExecutiveByIdentifier(identifier);
  }

  // Self-service: the caller's own current term(s). A member can hold two
  // positions at once, so this returns every current term. Non-executives
  // (and accounts with no linked member record) just get [].
  async findMyCurrentTerms(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { memberId: true },
    });
    if (!user?.memberId) return [];

    return this.prisma.executive.findMany({
      where: { memberId: user.memberId, isCurrent: true },
      include: { position: true },
      orderBy: { startDate: 'asc' },
    });
  }

  // Self-service: a current executive editing the social links on their own
  // public executive card. The links live on the term row, and someone
  // holding two positions is still one person — update every current term.
  async updateMySocials(
    actor: AuthUser,
    dto: UpdateMySocialsDto,
    req?: Request,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { memberId: true },
    });
    const memberId = user?.memberId;
    const terms = memberId
      ? await this.prisma.executive.findMany({
          where: { memberId, isCurrent: true },
          include: { member: true, position: true },
        })
      : [];

    if (!memberId || terms.length === 0) {
      throw new ForbiddenException(
        'Only current executives can edit their social links.',
      );
    }

    const data: { linkedinUrl?: string | null; xUrl?: string | null } = {};
    if (dto.linkedinUrl !== undefined)
      data.linkedinUrl = dto.linkedinUrl || null;
    if (dto.xUrl !== undefined) data.xUrl = dto.xUrl || null;
    if (Object.keys(data).length === 0) return terms;

    await this.prisma.executive.updateMany({
      where: { memberId, isCurrent: true },
      data,
    });

    const updated = await this.prisma.executive.findMany({
      where: { memberId, isCurrent: true },
      include: { position: true },
      orderBy: { startDate: 'asc' },
    });

    const { firstName, lastName } = terms[0].member;
    void this.auditLogs
      .createLog(
        'UPDATE',
        'EXECUTIVE',
        actor,
        terms[0].id,
        `${firstName} ${lastName} updated their executive social links`,
        {
          before: terms.map(({ id, linkedinUrl, xUrl }) => ({
            id,
            linkedinUrl,
            xUrl,
          })),
          after: updated.map(({ id, linkedinUrl, xUrl }) => ({
            id,
            linkedinUrl,
            xUrl,
          })),
        },
        req,
      )
      .catch((err: unknown) =>
        this.logger.error('Audit Log failed', String(err)),
      );

    return updated;
  }

  async update(
    identifier: string,
    dto: UpdateExecutiveDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    // 1. Find the actual internal database ID
    const executive = await this.getExecutiveByIdentifier(identifier);

    this.assertActorMayTouchPosition(actor, executive.position);
    if (dto.positionId && dto.positionId !== executive.positionId) {
      const newPosition = await this.prisma.position.findUnique({
        where: { id: dto.positionId },
        select: { title: true, permissions: true },
      });
      if (!newPosition) {
        throw new NotFoundException(`Position not found.`);
      }
      this.assertActorMayTouchPosition(actor, newPosition);
    }

    // 2. Clone the DTO, drop the identifier, and normalize date strings
    // (Prisma 7 rejects date-only strings for DateTime fields)
    const updateData: {
      positionId?: string;
      startDate?: Date;
      endDate?: Date;
      isCurrent?: boolean;
      linkedinUrl?: string | null;
      xUrl?: string | null;
    } = {
      positionId: dto.positionId,
      isCurrent: dto.isCurrent,
    };
    if (dto.startDate) updateData.startDate = new Date(dto.startDate);
    if (dto.endDate) updateData.endDate = new Date(dto.endDate);
    if (dto.linkedinUrl !== undefined)
      updateData.linkedinUrl = dto.linkedinUrl || null;
    if (dto.xUrl !== undefined) updateData.xUrl = dto.xUrl || null;

    // 3. Update using the secure UUID
    const updated = await this.prisma.executive.update({
      where: { id: executive.id },
      data: updateData,
      include: { member: true, position: true },
    });

    this.logger.log(`Executive role updated: ${identifier}`);

    this.permissions.invalidate();

    void this.auditLogs
      .createLog(
        'UPDATE',
        'EXECUTIVE',
        actor,
        updated.id,
        `Updated executive term of ${updated.member.firstName} ${updated.member.lastName} (${updated.position.title})`,
        { before: executive, after: updated },
        req,
      )
      .catch((err: unknown) =>
        this.logger.error('Audit Log failed', String(err)),
      );

    return updated;
  }

  async remove(identifier: string, actor?: AuthUser, req?: Request) {
    const executive = await this.getExecutiveByIdentifier(identifier);

    this.assertActorMayTouchPosition(actor, executive.position);

    await this.prisma.executive.delete({
      where: { id: executive.id },
    });

    this.logger.log(`Executive role removed: ${identifier}`);

    this.permissions.invalidate();

    void this.auditLogs
      .createLog(
        'DELETE',
        'EXECUTIVE',
        actor,
        executive.id,
        `Removed executive term of ${executive.member.firstName} ${executive.member.lastName} (${executive.position.title})`,
        { before: executive },
        req,
      )
      .catch((err: unknown) =>
        this.logger.error('Audit Log failed', String(err)),
      );

    return { message: `Executive role removed successfully.` };
  }

  /**
   * Handover: explicitly end every current executive term. Deliberately a
   * standalone human-triggered action — neither academic-year activation nor
   * the September cron ever ends terms as a side effect.
   */
  async endAllCurrentTerms(actor?: AuthUser, req?: Request) {
    const now = new Date();

    const currentTerms = await this.prisma.executive.findMany({
      where: { isCurrent: true },
      include: { member: true, position: true },
    });

    if (currentTerms.length > 0) {
      await this.prisma.executive.updateMany({
        where: { isCurrent: true },
        data: { isCurrent: false, endDate: now },
      });
    }

    this.logger.log(`Ended ${currentTerms.length} current executive terms`);

    this.permissions.invalidate();

    void this.auditLogs
      .createLog(
        'END_ALL_TERMS',
        'EXECUTIVE',
        actor,
        undefined,
        `Ended all current executive terms (${currentTerms.length}) for handover`,
        { before: currentTerms },
        req,
      )
      .catch((err: unknown) =>
        this.logger.error('Audit Log failed', String(err)),
      );

    return { ended: currentTerms.length };
  }
}
