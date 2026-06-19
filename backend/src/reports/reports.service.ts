import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as ExcelJS from 'exceljs';
import { Member, Payment } from '@prisma/client';

/**
 * Interface to ensure type safety for the summary report
 */
interface SummaryReport {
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

  async getMembersReport(): Promise<(Member & { guardian: any })[]> {
    return this.prisma.member.findMany({
      include: { guardian: true },
      orderBy: { firstName: 'asc' },
    });
  }

  async getPaymentsReport(): Promise<
    (Payment & { member: any; recordedBy: any })[]
  > {
    return this.prisma.payment.findMany({
      include: {
        member: true,
        recordedBy: true,
      },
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
      this.prisma.member.count({ where: { isAlumni: true } }),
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

  async exportMembers(): Promise<Buffer> {
    const members = await this.prisma.member.findMany();
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Members');

    // ... column setup ...
    worksheet.columns = [{ header: 'First Name', key: 'firstName', width: 20 }];

    members.forEach((m) => worksheet.addRow({ firstName: m.firstName }));

    // Apply the double-cast to resolve the TS2352 error
    const buffer = await workbook.xlsx.writeBuffer();

    // Cast to 'unknown' first, then to 'Buffer'
    return buffer as unknown as Buffer;
  }

  async exportPayments(): Promise<Buffer> {
    const payments = await this.prisma.payment.findMany({
      include: {
        member: true,
        recordedBy: true,
      },
      orderBy: { paymentDate: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Payments');

    worksheet.columns = [
      { header: 'Member', key: 'member', width: 30 },
      { header: 'Amount', key: 'amount', width: 15 },
      { header: 'Type', key: 'type', width: 20 },
      { header: 'Method', key: 'method', width: 20 },
      { header: 'Status', key: 'status', width: 20 },
      { header: 'Date', key: 'date', width: 25 },
      { header: 'Recorded By', key: 'recordedBy', width: 30 },
    ];

    worksheet.getRow(1).font = { bold: true };
    worksheet.autoFilter = { from: 'A1', to: 'G1' };
    worksheet.views = [{ state: 'frozen', ySplit: 1 }];

    payments.forEach((payment) => {
      worksheet.addRow({
        member: `${payment.member.firstName} ${payment.member.lastName}`,
        amount: Number(payment.amount),
        type: payment.paymentType,
        method: payment.paymentMethod,
        status: payment.paymentStatus,
        date: payment.paymentDate.toISOString(),
        recordedBy: payment.recordedBy?.email ?? 'System',
      });
    });

    // Fix applied here: Await the buffer and then cast
    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as unknown as Buffer;
  }
}
