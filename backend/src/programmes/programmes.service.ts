import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Programme } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ActiveUserPayload } from '../common/types/active-user.type';
import { CreateProgrammeDto } from './dto/create-programme.dto';
import { UpdateProgrammeDto } from './dto/update-programme.dto';

// Ascending sortOrder, then name — so an association can float its common
// programmes to the top and everything else stays predictably alphabetical.
const ORDER: Prisma.ProgrammeOrderByWithRelationInput[] = [
  { sortOrder: 'asc' },
  { name: 'asc' },
];

@Injectable()
export class ProgrammesService {
  private readonly logger = new Logger(ProgrammesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  /**
   * @param includeInactive admin screens need retired programmes so they can
   * be re-enabled; the public registration form must not offer them.
   */
  findAll(includeInactive = false): Promise<Programme[]> {
    return this.prisma.programme.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: ORDER,
    });
  }

  async findOne(id: string): Promise<Programme> {
    const programme = await this.prisma.programme.findUnique({ where: { id } });
    if (!programme) {
      throw new NotFoundException(`Programme "${id}" not found`);
    }
    return programme;
  }

  async create(
    dto: CreateProgrammeDto,
    activeUser: ActiveUserPayload,
  ): Promise<Programme> {
    const existing = await this.prisma.programme.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new ConflictException(
        `A programme named "${dto.name}" already exists.`,
      );
    }

    const programme = await this.prisma.programme.create({ data: dto });

    this.log(
      'CREATE',
      activeUser,
      programme,
      `Added programme: ${programme.name}`,
    );
    return programme;
  }

  async update(
    id: string,
    dto: UpdateProgrammeDto,
    activeUser: ActiveUserPayload,
  ): Promise<Programme> {
    const before = await this.findOne(id);

    if (dto.name && dto.name !== before.name) {
      const clash = await this.prisma.programme.findUnique({
        where: { name: dto.name },
      });
      if (clash) {
        throw new ConflictException(
          `A programme named "${dto.name}" already exists.`,
        );
      }
    }

    const programme = await this.prisma.programme.update({
      where: { id },
      data: dto,
    });

    this.log(
      'UPDATE',
      activeUser,
      programme,
      `Updated programme: ${programme.name}`,
      before,
    );
    return programme;
  }

  /**
   * Hard delete. Members keep the programme string they were assigned — it is
   * a plain column, not a relation — so removing a row only takes it out of
   * the dropdowns. Deactivating instead is the gentler option and is what the
   * admin UI offers first.
   */
  async remove(id: string, activeUser: ActiveUserPayload): Promise<void> {
    const before = await this.findOne(id);
    await this.prisma.programme.delete({ where: { id } });

    this.log(
      'DELETE',
      activeUser,
      before,
      `Removed programme: ${before.name}`,
      before,
    );
  }

  /**
   * Replaces the whole list in one transaction.
   *
   * The editor is a table an admin reorders and edits in bulk, so saving row
   * by row would leave the list half-updated if one name collided. Names are
   * the identity here: rows are matched on name, which is what makes a
   * reorder-and-rename in a single save behave predictably.
   */
  async replaceAll(
    programmes: CreateProgrammeDto[],
    activeUser: ActiveUserPayload,
  ): Promise<Programme[]> {
    const names = programmes.map((p) => p.name);
    const duplicate = names.find((n, i) => names.indexOf(n) !== i);
    if (duplicate) {
      throw new ConflictException(
        `"${duplicate}" is listed twice — programme names must be unique.`,
      );
    }

    await this.prisma.$transaction([
      // An empty `notIn` matches every row, so submitting an empty list
      // clears the picklist — the intended way to opt out of it.
      this.prisma.programme.deleteMany({ where: { name: { notIn: names } } }),
      ...programmes.map((p, index) =>
        this.prisma.programme.upsert({
          where: { name: p.name },
          update: {
            department: p.department ?? null,
            sortOrder: p.sortOrder ?? index,
            isActive: p.isActive ?? true,
          },
          create: {
            name: p.name,
            department: p.department ?? null,
            sortOrder: p.sortOrder ?? index,
            isActive: p.isActive ?? true,
          },
        }),
      ),
    ]);

    void this.auditLogs
      .createLog(
        'UPDATE',
        'PROGRAMME',
        activeUser,
        'programmes',
        `Replaced the programme list (${programmes.length} entr${programmes.length === 1 ? 'y' : 'ies'})`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for programme list replacement',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Programme list replaced: ${programmes.length} entries`);
    return this.findAll(true);
  }

  private log(
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    activeUser: ActiveUserPayload,
    programme: Programme,
    message: string,
    before?: Programme,
  ): void {
    void this.auditLogs
      .createLog(
        action,
        'PROGRAMME',
        activeUser,
        programme.id,
        message,
        before ? { before, after: programme } : undefined,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for programme mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(message);
  }
}
