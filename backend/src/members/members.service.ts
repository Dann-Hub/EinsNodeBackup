import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { MemberQueryDto } from './dto/member-query.dto';
import { Member, Prisma, MemberCategory } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import * as xlsx from 'xlsx';
import { BadRequestException } from '@nestjs/common';

interface ExcelMemberRow {
  firstName?: string;
  lastName?: string;
  otherNames?: string;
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  // --- ADDED: Automation Logic ---
  private determineMemberCategory(level?: string | number): MemberCategory {
    if (!level) return MemberCategory.NEW;

    // The .toString() here safely handles both strings and numbers now!
    const cleanLevel = level.toString().trim().toLowerCase();

    if (
      ['200', '300', '400', '500', '600'].some((l) => cleanLevel.includes(l))
    ) {
      return MemberCategory.CONTINUING;
    }

    return MemberCategory.NEW;
  }

  async create(dto: CreateMemberDto): Promise<Member> {
    const automatedCategory = this.determineMemberCategory(dto.level);

    const member = await this.prisma.member.create({
      data: {
        ...dto,
        memberCategory: automatedCategory, // Overrides any category sent from frontend
      },
    });

    await this.auditLogs.createLog(
      'CREATE',
      'MEMBER',
      undefined,
      member.id,
      `Created member ${member.firstName} ${member.lastName}`,
    );

    return member;
  }

  async findOne(identifier: string) {
    // Convert to uppercase to ensure "ua123" matches "UA123"
    const cleanIdentifier = identifier.trim().toUpperCase();

    const member = await this.prisma.member.findFirst({
      where: {
        OR: [
          { indexNumber: cleanIdentifier },
          { referenceNumber: cleanIdentifier },
        ],
      },
      include: {
        user: true, // Fetch the linked user account if it exists
      },
    });

    // 1. Handle the "Not Found" case cleanly
    if (!member) {
      throw new NotFoundException(
        `Student with identifier ${cleanIdentifier} not found`,
      );
    }

    // 2. Security Best Practice: Strip the full 'user' object out
    // so you don't accidentally send hashed passwords to the frontend.
    const { user, ...memberData } = member;

    // 3. Return the clean data with the boolean flag
    return {
      ...memberData,
      hasUserAccount: !!user,
    };
  }

  // --- REFACTORED: Upload Photo ---
  async uploadPhoto(identifier: string, filename: string): Promise<Member> {
    const member = await this.findOne(identifier); // Resolves ID
    return this.prisma.member.update({
      where: { id: member.id }, // Always use the resolved internal ID for Prisma operations
      data: { photoUrl: `/uploads/${filename}` },
    });
  }

  // --- REFACTORED: Update Method ---
  async update(identifier: string, dto: UpdateMemberDto): Promise<Member> {
    const member = await this.findOne(identifier); // Resolves ID

    const updateData: Prisma.MemberUpdateInput = { ...dto };
    if (dto.level) {
      updateData.memberCategory = this.determineMemberCategory(dto.level);
    }

    const updatedMember = await this.prisma.member.update({
      where: { id: member.id }, // Safely update using the resolved ID
      data: updateData,
    });

    await this.auditLogs.createLog(
      'UPDATE',
      'MEMBER',
      undefined,
      member.id,
      `Updated member ${member.firstName} ${member.lastName}`,
    );

    return updatedMember;
  }

  // --- REFACTORED: Remove Method ---
  async remove(identifier: string): Promise<{ message: string }> {
    const member = await this.findOne(identifier); // Resolves ID

    await this.prisma.member.delete({
      where: { id: member.id }, // Safely delete using the resolved ID
    });

    await this.auditLogs.createLog(
      'DELETE',
      'MEMBER',
      undefined,
      member.id,
      `Deleted member ${member.firstName} ${member.lastName}`,
    );

    return { message: 'Member deleted successfully' };
  }

  // --- REFACTORED: Payment History ---
  async getPaymentHistory(identifier: string) {
    // 1. Resolve the member using our smart lookup
    const memberRef = await this.findOne(identifier);

    // 2. Fetch the detailed history using the resolved internal ID
    const member = await this.prisma.member.findUnique({
      where: { id: memberRef.id },
      include: {
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
      },
    });

    // --- FIX: Add the null check to satisfy TypeScript ---
    if (!member) {
      throw new NotFoundException('Member history could not be retrieved');
    }

    // The rest of your logic remains exactly the same!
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
      membershipStatus,
    } = query;

    const where: Prisma.MemberWhereInput = {
      ...(programme && { programme }),
      ...(department && { department }),
      ...(level && { level }),
      ...(membershipStatus && { membershipStatus }),
      ...(search && {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { indexNumber: { contains: search, mode: 'insensitive' } },
          { referenceNumber: { contains: search, mode: 'insensitive' } }, // Optional: Added to search
          { email: { contains: search, mode: 'insensitive' } },
        ],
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

  async processBulkUpload(file: Express.Multer.File) {
    // Tell TypeScript this array will hold objects matching our interface
    let membersData: ExcelMemberRow[];

    try {
      const workbook = xlsx.read(file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      // Pass the interface into the sheet_to_json function
      membersData = xlsx.utils.sheet_to_json<ExcelMemberRow>(worksheet, {
        raw: false,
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

    // 2. Process each row
    for (const [index, row] of membersData.entries()) {
      // --- FIX: Handle missing fields outside the try/catch ---
      if (!row.firstName || !row.lastName) {
        failCount++;
        failedRows.push({
          rowNumber: index + 2,
          student:
            `${row.firstName || 'Unknown'} ${row.lastName || 'Unknown'}`.trim(),
          reason: 'Missing required fields: firstName or lastName',
        });
        continue; // 👈 This skips the rest of the loop and moves to the next Excel row
      }

      // --- Now the try/catch is ONLY for actual database/Prisma errors ---
      try {
        const automatedCategory = this.determineMemberCategory(row.level);

        await this.prisma.member.create({
          data: {
            firstName: String(row.firstName).trim(),
            lastName: String(row.lastName).trim(),
            otherNames: row.otherNames ? String(row.otherNames).trim() : null,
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
          student: `${row.firstName} ${row.lastName}`, // Safe to use here because of the check above!
          reason: errorMessage.includes('Unique constraint')
            ? 'Duplicate Index/Reference Number or Email'
            : errorMessage,
        });
      }
    }

    // 3. Log and Return Results
    await this.auditLogs.createLog(
      'CREATE',
      'MEMBER',
      undefined,
      undefined,
      `Bulk uploaded members via Excel: ${successCount} successful, ${failCount} failed.`,
    );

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
}
