import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as ExcelJS from 'exceljs';
import { MemberCategory } from '@prisma/client';
import { Prisma } from '@prisma/client';

export type MemberWithGuardian = Prisma.MemberGetPayload<{
  include: { guardian: true };
}>;

export type PaymentWithRelations = Prisma.PaymentGetPayload<{
  include: { member: true; recordedBy: true };
}>;

/**
 * Interface to ensure type safety for the summary report
 */
export interface SummaryReport {
  totalMembers: number;
  activeMembers: number;
  alumniMembers: number;
  totalPayments: number;
  totalEvents: number;
  totalAnnouncements: number;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // --- EXISTING METHODS ---
  async getMembersReport(): Promise<MemberWithGuardian[]> {
    return this.prisma.member.findMany({
      include: { guardian: true },
      orderBy: { firstName: 'asc' },
    });
  }

  async getPaymentsReport(): Promise<PaymentWithRelations[]> {
    return this.prisma.payment.findMany({
      include: { member: true, recordedBy: true },
      orderBy: { paymentDate: 'desc' },
    });
  }

  async getSummary(): Promise<SummaryReport> {
    const [
      totalMembers,
      activeMembers,
      alumniMembers,
      totalPayments,
      totalEvents,
      totalAnnouncements,
    ] = await Promise.all([
      this.prisma.member.count(),
      this.prisma.member.count({ where: { membershipStatus: 'ACTIVE' } }),
      this.prisma.member.count({ where: { memberCategory: 'ALUMNI' } }), // Updated to use your enum
      this.prisma.payment.count(),
      this.prisma.event.count(),
      this.prisma.announcement.count(),
    ]);
    return {
      totalMembers,
      activeMembers,
      alumniMembers,
      totalPayments,
      totalEvents,
      totalAnnouncements,
    };
  }

  // --- NEW: FILTERED EXPORT LOGIC ---
  async exportMembersByFilter(
    filterType?: 'CATEGORY' | 'DEPARTMENT' | 'LEVEL' | 'PROGRAMME',
    value?: string,
  ): Promise<Buffer> {
    // 2. Explicitly type 'where' using the generated Prisma input type
    const where: Prisma.MemberWhereInput = {};

    if (filterType && value) {
      if (filterType === 'CATEGORY') {
        where.memberCategory = value as MemberCategory;
      } else if (filterType === 'DEPARTMENT') {
        where.department = value;
      } else if (filterType === 'LEVEL') {
        where.level = value;
      } else if (filterType === 'PROGRAMME') {
        where.programme = value;
      }
    }

    const members = await this.prisma.member.findMany({ where });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Report');

    worksheet.columns = [
      { header: 'First Name', key: 'firstName', width: 20 },
      { header: 'Last Name', key: 'lastName', width: 20 },
      { header: 'Index/Ref', key: 'id', width: 20 },
      { header: 'Category', key: 'category', width: 15 },
      { header: 'Level', key: 'level', width: 10 },
      { header: 'Department', key: 'department', width: 20 },
    ];

    members.forEach((m) => {
      worksheet.addRow({
        firstName: m.firstName,
        lastName: m.lastName,
        id: m.indexNumber || m.referenceNumber,
        category: m.memberCategory,
        level: m.level,
        department: m.department,
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as unknown as Buffer;
  }

  // --- EXISTING EXPORT METHODS ---
  async exportMembers(): Promise<Buffer> {
    return this.exportMembersByFilter(); // Re-use the new logic
  }

  async exportPayments(): Promise<Buffer> {
    const payments = await this.prisma.payment.findMany({
      include: { member: true, recordedBy: true },
      orderBy: { paymentDate: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Payments');

    worksheet.columns = [
      { header: 'Member', key: 'member', width: 30 },
      { header: 'Amount', key: 'amount', width: 15 },
      { header: 'Type', key: 'type', width: 20 },
      { header: 'Status', key: 'status', width: 20 },
      { header: 'Date', key: 'date', width: 25 },
    ];

    payments.forEach((payment) => {
      worksheet.addRow({
        member: `${payment.member.firstName} ${payment.member.lastName}`,
        amount: Number(payment.amount),
        type: payment.paymentType,
        status: payment.paymentStatus,
        date: payment.paymentDate.toISOString(),
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as unknown as Buffer;
  }
}
