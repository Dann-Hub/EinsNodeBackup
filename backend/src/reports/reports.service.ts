import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as ExcelJS from 'exceljs';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMembersReport() {
    return this.prisma.member.findMany({
      include: {
        guardian: true,
      },
      orderBy: {
        firstName: 'asc',
      },
    });
  }

  async getPaymentsReport() {
    return this.prisma.payment.findMany({
      include: {
        member: true,
        recordedBy: true,
      },
      orderBy: {
        paymentDate: 'desc',
      },
    });
  }

  async getSummary() {
    const [
      totalMembers,
      activeMembers,
      alumniMembers,
      totalPayments,
      totalEvents,
      totalAnnouncements,
    ] = await Promise.all([
      this.prisma.member.count(),

      this.prisma.member.count({
        where: {
          membershipStatus: 'ACTIVE',
        },
      }),

      this.prisma.member.count({
        where: {
          isAlumni: true,
        },
      }),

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

  async exportMembers() {
    const members = await this.prisma.member.findMany({
      include: {
        guardian: true,
      },
      orderBy: {
        firstName: 'asc',
      },
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Members');

    worksheet.columns = [
      {
        header: 'First Name',
        key: 'firstName',
        width: 20,
      },
      {
        header: 'Last Name',
        key: 'lastName',
        width: 20,
      },
      {
        header: 'Email',
        key: 'email',
        width: 30,
      },
      {
        header: 'Phone',
        key: 'phone',
        width: 20,
      },
      {
        header: 'Status',
        key: 'status',
        width: 15,
      },
    ];

    worksheet.getRow(1).font = {
      bold: true,
    };

    worksheet.autoFilter = {
      from: 'A1',
      to: 'E1',
    };

    worksheet.views = [
      {
        state: 'frozen',
        ySplit: 1,
      },
    ];

    members.forEach((member) => {
      worksheet.addRow({
        firstName: member.firstName,
        lastName: member.lastName,
        email: member.email,
        phone: member.phone,
        status: member.membershipStatus,
      });
    });

    return workbook.xlsx.writeBuffer();
  }

  async exportPayments() {
    const payments = await this.prisma.payment.findMany({
      include: {
        member: true,
        recordedBy: true,
      },

      orderBy: {
        paymentDate: 'desc',
      },
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Payments');

    worksheet.columns = [
      {
        header: 'Member',
        key: 'member',
        width: 30,
      },
      {
        header: 'Amount',
        key: 'amount',
        width: 15,
      },
      {
        header: 'Type',
        key: 'type',
        width: 20,
      },
      {
        header: 'Method',
        key: 'method',
        width: 20,
      },
      {
        header: 'Status',
        key: 'status',
        width: 20,
      },
      {
        header: 'Date',
        key: 'date',
        width: 25,
      },
      {
        header: 'Recorded By',
        key: 'recordedBy',
        width: 30,
      },
    ];

    worksheet.getRow(1).font = {
      bold: true,
    };

    worksheet.autoFilter = {
      from: 'A1',
      to: 'G1',
    };

    worksheet.views = [
      {
        state: 'frozen',
        ySplit: 1,
      },
    ];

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

    return workbook.xlsx.writeBuffer();
  }
}
