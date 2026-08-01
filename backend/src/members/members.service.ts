import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { MemberQueryDto } from './dto/member-query.dto';
import { Gender, Member, Prisma, UserRole } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PermissionsService } from '../auth/permissions.service';
import { Workbook } from 'exceljs';
import { Request } from 'express'; // <-- 1. Import Express Request
import { ActiveUserPayload } from '../common/types/active-user.type';
import { determineMemberCategory } from '../common/member-category';

interface ExcelMemberRow {
  firstName?: string;
  lastName?: string;
  otherNames?: string;
  gender?: string;
  email?: string;
  phone?: string | number;
  indexNumber?: string | number;
  referenceNumber?: string | number;
  department?: string;
  programme?: string;
  level?: string | number;
}

@Injectable()
export class MembersService {
  private readonly logger = new Logger(MembersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly storage: StorageService,
    private readonly permissions: PermissionsService,
  ) {}

  private handlePrismaError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        const target = error.meta?.target;

        let field = 'unique field';
        if (Array.isArray(target)) {
          field = target.join(', ');
        } else if (typeof target === 'string') {
          field = target;
        }

        this.logger.warn(`Member mutation rejected: duplicate ${field}`);
        throw new ConflictException(
          `A member with this ${field} already exists in the system.`,
        );
      }

      if (error.code === 'P2003') {
        this.logger.warn(
          'Member deletion rejected: Member has existing payment records',
        );
        throw new ConflictException(
          'This member has existing payment records and cannot be deleted. ' +
            'Set their membership status to SUSPENDED or DECEASED instead to remove them from active rosters while keeping their payment history intact.',
        );
      }
    }
    this.logger.error(
      'Unhandled Prisma error in MembersService',
      error instanceof Error ? error.stack : String(error),
    );
    throw error;
  }

  /**
   * Safe string extraction from an exceljs cell value (mirrors the helper
   * in payments.service.ts) — handles plain values, formula results, and
   * rich text runs.
   */
  private getCellString(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number' || typeof value === 'boolean')
      return String(value);
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object') {
      const obj = value as {
        text?: string;
        result?: string | number;
        richText?: { text: string }[];
      };
      if (obj.result !== undefined) return String(obj.result).trim();
      if (obj.text !== undefined) return String(obj.text).trim();
      if (Array.isArray(obj.richText))
        return obj.richText
          .map((rt) => rt.text)
          .join('')
          .trim();
    }
    return '';
  }

  // 2. Added req: Request parameter
  async create(
    dto: CreateMemberDto,
    activeUser: ActiveUserPayload,
    req: Request,
  ): Promise<Member> {
    try {
      const automatedCategory = determineMemberCategory(dto.level);

      const member = await this.prisma.member.create({
        data: {
          ...dto,
          memberCategory: automatedCategory,
        },
      });

      // Passed req as the 4th argument, shifting member.id and description to 5th and 6th
      await this.auditLogs.createLog(
        'CREATE',
        'MEMBER',
        activeUser,
        member.id,
        `Created member ${member.firstName} ${member.otherNames} ${member.lastName}`,
        undefined,
        req,
        undefined, // tx placeholder
        member, // <-- Pass the newly created member as the fallback
      );

      this.logger.log(
        `Member created: ${member.indexNumber || member.referenceNumber || member.id}`,
      );

      return member;
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async findOne(identifier: string) {
    const cleanIdentifier = identifier.trim().toUpperCase();

    const member = await this.prisma.member.findFirst({
      where: {
        OR: [
          { indexNumber: cleanIdentifier },
          { referenceNumber: cleanIdentifier },
        ],
      },
      include: {
        user: true,
      },
    });

    if (!member) {
      throw new NotFoundException(
        `Student with identifier ${cleanIdentifier} not found`,
      );
    }

    const { user, ...memberData } = member;

    return {
      ...memberData,
      hasUserAccount: !!user,
    };
  }

  /**
   * SECURITY: findOne() above returns the full Member record (DOB, phone,
   * WhatsApp, address, etc.) and is used everywhere internally — do not
   * change its shape. This wraps it for the public, unauthenticated
   * `GET /members/:identifier` route instead, which two legitimate flows
   * depend on staying reachable without a login:
   *   - the public payment portal confirming "is this really you" by name
   *   - self-registration prefilling the form for a student an admin
   *     already imported but who hasn't claimed a login yet
   * Neither of those needs more than name/programme/level once the member
   * already has an account, so that's the only case we cut down: an
   * ADMIN/PATRON caller, an executive holding members.view, or a lookup on
   * a not-yet-claimed member still gets the full record; everyone else gets
   * the minimal projection.
   */
  async findOneForRequest(
    identifier: string,
    requestingUser?: Pick<ActiveUserPayload, 'id' | 'role'> | null,
  ) {
    const member = await this.findOne(identifier);

    let isPrivileged =
      requestingUser?.role === UserRole.ADMIN ||
      requestingUser?.role === UserRole.PATRON;

    if (!isPrivileged && requestingUser?.role === UserRole.MEMBER) {
      const access = await this.permissions.getEffectiveAccess({
        id: requestingUser.id,
        role: UserRole.MEMBER,
      });
      isPrivileged = access.permissions.includes('members.view');
    }

    if (isPrivileged || !member.hasUserAccount) {
      return member;
    }

    return {
      id: member.id,
      firstName: member.firstName,
      lastName: member.lastName,
      otherNames: member.otherNames,
      gender: member.gender,
      indexNumber: member.indexNumber,
      referenceNumber: member.referenceNumber,
      programme: member.programme,
      level: member.level,
      hasUserAccount: member.hasUserAccount,
    };
  }

  // 3. Added req: Request parameter
  async uploadPhoto(
    identifier: string,
    file: Express.Multer.File,
    activeUser: ActiveUserPayload,
    req: Request,
  ): Promise<Member> {
    const member = await this.findOne(identifier);

    // MEMBER callers may only change their own photo — admins, patrons, and
    // executives holding members.manage can change anyone's. Ownership is
    // resolved via User.memberId (the FK for the User↔Member relation;
    // Member.userId is never written).
    if (activeUser.role === UserRole.MEMBER) {
      const access = await this.permissions.getEffectiveAccess({
        id: activeUser.id,
        role: UserRole.MEMBER,
      });
      if (!access.permissions.includes('members.manage')) {
        const caller = await this.prisma.user.findUnique({
          where: { id: activeUser.id },
          select: { memberId: true },
        });
        if (!caller?.memberId || caller.memberId !== member.id) {
          throw new ForbiddenException(
            "You are not allowed to change another member's photo.",
          );
        }
      }
    }

    const photoUrl = await this.storage.uploadFile(file, 'member-photos');
    const updatedMember = await this.prisma.member.update({
      where: { id: member.id },
      data: { photoUrl },
    });

    // Passed req as the 4th argument
    await this.auditLogs.createLog(
      'UPDATE',
      'MEMBER',
      activeUser,
      member.id,
      `Uploaded new photo for ${member.firstName} ${member.otherNames} ${member.lastName}`,
      undefined,
      req,
      undefined,
      member,
    );

    this.logger.log(
      `Photo uploaded for member ${member.indexNumber || member.referenceNumber || member.id}`,
    );

    return updatedMember;
  }

  async update(
    identifier: string,
    dto: UpdateMemberDto,
    activeUser: ActiveUserPayload,
    req: Request, // Changed typing from any to Request
  ): Promise<Member> {
    const member = await this.findOne(identifier);

    try {
      const beforeState = { ...member };

      const updateData: Prisma.MemberUpdateInput = { ...dto };
      if (dto.level) {
        updateData.memberCategory = determineMemberCategory(dto.level);
      }

      const updatedMember = await this.prisma.member.update({
        where: { id: member.id },
        data: updateData,
      });

      await this.auditLogs.createLog(
        'UPDATE',
        'MEMBER',
        activeUser,
        member.id,
        `Updated member ${member.firstName} ${member.lastName}`,
        { before: beforeState, after: updatedMember }, // actual snapshots
        req,
        undefined,
        updatedMember,
      );

      this.logger.log(
        `Member updated: ${member.indexNumber || member.referenceNumber || member.id}`,
      );

      return updatedMember;
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  // 4. Added req: Request parameter
  async remove(
    identifier: string,
    activeUser: ActiveUserPayload,
    req: Request,
  ): Promise<{ message: string }> {
    const member = await this.findOne(identifier);

    try {
      await this.prisma.member.delete({
        where: { id: member.id },
      });
    } catch (error) {
      this.handlePrismaError(error);
    }

    // Passed req as the 4th argument
    await this.auditLogs.createLog(
      'DELETE',
      'MEMBER',
      activeUser,
      member.id,
      `Deleted member ${member.firstName} ${member.lastName}`,
      undefined,
      req,
      undefined,
      member,
    );

    this.logger.log(
      `Member deleted: ${member.indexNumber || member.referenceNumber || member.id}`,
    );

    return { message: 'Member deleted successfully' };
  }

  async getPaymentHistory(identifier: string) {
    const memberRef = await this.findOne(identifier);

    const member = await this.prisma.member.findUnique({
      where: { id: memberRef.id },
      include: {
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
      },
    });

    if (!member) {
      throw new NotFoundException('Member history could not be retrieved');
    }

    const totalPaid = member.payments.reduce(
      (sum, p) => sum + Number(p.amount),
      0,
    );
    const duesPaid = member.payments
      .filter((p) => p.paymentType === 'DUES')
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const donations = member.payments
      .filter((p) => p.paymentType === 'DONATION')
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const fullPayments = member.payments.filter(
      (p) => p.paymentStatus === 'FULL',
    ).length;
    const partialPayments = member.payments.filter(
      (p) => p.paymentStatus === 'PARTIAL',
    ).length;

    return {
      member: {
        id: member.id,
        firstName: member.firstName,
        otherNames: member.otherNames,
        lastName: member.lastName,
        indexNumber: member.indexNumber,
        referenceNumber: member.referenceNumber,
        department: member.department,
        programme: member.programme,
        level: member.level,
      },
      summary: {
        totalPayments: member.payments.length,
        totalPaid,
        duesPaid,
        donations,
        fullPayments,
        partialPayments,
        lastPayment:
          member.payments.length > 0 ? member.payments[0].paymentDate : null,
      },
      payments: member.payments,
    };
  }

  async findAll(query: MemberQueryDto) {
    const {
      page = 1,
      limit = 20,
      search,
      programme,
      department,
      level,
      gender,
      membershipStatus,
    } = query;

    const where: Prisma.MemberWhereInput = {
      ...(programme && { programme }),
      ...(department && { department }),
      ...(level && { level }),
      ...(gender && { gender }),
      ...(membershipStatus && { membershipStatus }),
      // 👇 Updated multi-word search logic
      ...(search && {
        AND: search
          .trim()
          .split(/\s+/)
          .map((word) => ({
            OR: [
              { firstName: { contains: word, mode: 'insensitive' } },
              { otherNames: { contains: word, mode: 'insensitive' } },
              { lastName: { contains: word, mode: 'insensitive' } },
              { indexNumber: { contains: word, mode: 'insensitive' } },
              { referenceNumber: { contains: word, mode: 'insensitive' } },
              { email: { contains: word, mode: 'insensitive' } },
            ],
          })),
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.member.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.member.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // 5. Added req: Request parameter
  async processBulkUpload(
    file: Express.Multer.File,
    activeUser: ActiveUserPayload,
    req: Request,
  ) {
    let membersData: ExcelMemberRow[];

    try {
      const workbook = new Workbook();
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- see the identical cast/comment in payments.service.ts::processBulkUpload
      await workbook.xlsx.load(file.buffer as any);
      const worksheet = workbook.worksheets[0];
      if (!worksheet) throw new Error('No worksheet found');

      // Map header row -> column index so the uploaded file's column order
      // doesn't matter, matching the previous xlsx.utils.sheet_to_json
      // header-keyed behavior instead of hardcoding column positions.
      const expectedFields: (keyof ExcelMemberRow)[] = [
        'firstName',
        'lastName',
        'otherNames',
        'gender',
        'email',
        'phone',
        'indexNumber',
        'referenceNumber',
        'department',
        'programme',
        'level',
      ];
      const columnByField = new Map<keyof ExcelMemberRow, number>();
      worksheet.getRow(1).eachCell((cell, colNumber) => {
        const header = this.getCellString(cell.value) as keyof ExcelMemberRow;
        if (expectedFields.includes(header)) {
          columnByField.set(header, colNumber);
        }
      });

      membersData = [];
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // header row

        const entry: ExcelMemberRow = {};
        let hasAnyValue = false;

        for (const field of expectedFields) {
          const colNumber = columnByField.get(field);
          if (!colNumber) continue;
          const value = this.getCellString(row.getCell(colNumber).value);
          if (value) {
            entry[field] = value;
            hasAnyValue = true;
          }
        }

        if (hasAnyValue) membersData.push(entry);
      });
    } catch {
      throw new BadRequestException(
        'Failed to read the Excel file. Make sure it is not corrupted.',
      );
    }

    if (!membersData || membersData.length === 0) {
      throw new BadRequestException(
        'The uploaded Excel sheet appears to be empty.',
      );
    }

    let successCount = 0;
    let failCount = 0;
    const failedRows: { rowNumber: number; student: string; reason: string }[] =
      [];

    for (const [index, row] of membersData.entries()) {
      if (!row.firstName || !row.lastName) {
        failCount++;
        failedRows.push({
          rowNumber: index + 2,
          student:
            `${row.firstName || 'Unknown'} ${row.lastName || 'Unknown'}`.trim(),
          reason: 'Missing required fields: firstName or lastName',
        });
        continue;
      }

      try {
        const automatedCategory = determineMemberCategory(row.level);

        await this.prisma.member.create({
          data: {
            firstName: String(row.firstName).trim(),
            lastName: String(row.lastName).trim(),
            otherNames: row.otherNames ? String(row.otherNames).trim() : null,
            gender: (row.gender
              ? String(row.gender).trim().toUpperCase()
              : undefined) as Gender,
            email: row.email ? String(row.email).trim().toLowerCase() : null,
            phone: row.phone ? String(row.phone).trim() : null,
            indexNumber: row.indexNumber
              ? String(row.indexNumber).trim()
              : null,
            referenceNumber: row.referenceNumber
              ? String(row.referenceNumber).trim()
              : null,
            department: row.department ? String(row.department).trim() : null,
            programme: row.programme ? String(row.programme).trim() : null,
            level: row.level ? String(row.level).trim() : null,
            memberCategory: automatedCategory,
          },
        });

        successCount++;
      } catch (error) {
        failCount++;
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error occurred';

        failedRows.push({
          rowNumber: index + 2,
          student: `${row.firstName} ${row.lastName}`,
          reason: errorMessage.includes('Unique constraint')
            ? 'Duplicate Index/Reference Number or Email'
            : errorMessage,
        });
      }
    }

    // Passed req as the 4th argument, and undefined as the 5th (since there's no single member.id)
    await this.auditLogs.createLog(
      'CREATE',
      'MEMBER',
      activeUser,
      undefined,
      `Bulk uploaded members via Excel: ${successCount} successful, ${failCount} failed.`,
      undefined,
      req,
    );

    this.logger.log(
      `Bulk member upload processed: ${successCount}/${membersData.length} succeeded, ${failCount} failed`,
    );
    if (failCount > 0) {
      this.logger.warn(
        `Bulk member upload had ${failCount} failed row(s): ${failedRows.map((f) => `row ${f.rowNumber} (${f.student}): ${f.reason}`).join('; ')}`,
      );
    }

    return {
      message: 'Bulk upload processing complete.',
      results: {
        totalAttempted: membersData.length,
        successful: successCount,
        failed: failCount,
      },
      errors: failedRows,
    };
  }

  async findMemberByUserId(userId: string) {
    const member = await this.prisma.member.findFirst({
      where: {
        user: {
          // <-- 1. Target the 'user' relation
          id: userId, // <-- 2. Query the user's ID inside it
        },
      },
      include: { user: true },
    });

    if (!member) throw new NotFoundException('Member profile not found');
    return member;
  }

  /**
   * Promotes all members one academic level (100..500; graduation at 500).
   * Executed in descending order (500 -> 400 -> ... -> 100) so a member is
   * never promoted twice in one run. Alumni and deceased members are
   * untouched. Only called from the automated academic-year rollover.
   */
  async promoteAllMembers(txClient?: Prisma.TransactionClient) {
    const db = txClient || this.prisma;

    // Prevent re-processing existing alumni, and never rewrite the status of
    // a deceased member.
    const eligible = {
      memberCategory: { not: 'ALUMNI' },
      membershipStatus: { not: 'DECEASED' },
    } as const;

    // 1. Level 500 -> ALUMNI & GRADUATE
    await db.member.updateMany({
      where: { level: '500', ...eligible },
      data: {
        memberCategory: 'ALUMNI',
        membershipStatus: 'GRADUATE',
      },
    });

    // 2. Level 400 -> 500
    await db.member.updateMany({
      where: { level: '400', ...eligible },
      data: { level: '500' },
    });

    // 3. Level 300 -> 400
    await db.member.updateMany({
      where: { level: '300', ...eligible },
      data: { level: '400' },
    });

    // 4. Level 200 -> 300
    await db.member.updateMany({
      where: { level: '200', ...eligible },
      data: { level: '300' },
    });

    // 5. Level 100 -> 200 (Transition from FRESHER to CONTINUING)
    await db.member.updateMany({
      where: { level: '100', ...eligible },
      data: {
        level: '200',
        memberCategory: 'CONTINUING',
      },
    });

    this.logger.log(
      'All eligible members have been promoted to the next academic level.',
    );
  }
}
