import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentFilterDto } from './dto/payment-filter.dto';
import { Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly settingsService: SettingsService,
  ) {}

  async generateReceipt(id: string, res: Response) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },

      include: {
        member: true,
        recordedBy: true,
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    const doc = new PDFDocument();

    res.setHeader('Content-Type', 'application/pdf');

    res.setHeader(
      'Content-Disposition',
      `attachment; filename=receipt-${payment.id}.pdf`,
    );

    doc.pipe(res);

    doc.fontSize(20);
    doc.text('EINS ASSOCIATION', {
      align: 'center',
    });

    doc.moveDown();
    doc.fontSize(16);
    doc.text('PAYMENT RECEIPT');
    doc.moveDown();
    doc.text(`Member: ${payment.member.firstName} ${payment.member.lastName}`);
    doc.text(`Index Number: ${payment.member.indexNumber}`);
    doc.text(`Amount: GHS ${payment.amount.toString()}`);
    doc.text(`Payment Type: ${payment.paymentType}`);
    doc.text(`Payment Method: ${payment.paymentMethod}`);
    doc.text(`Date: ${payment.paymentDate.toLocaleDateString()}`);

    if (payment.receiptNumber) {
      doc.text(`Receipt No: ${payment.receiptNumber}`);
    }

    if (payment.transactionReference) {
      doc.text(`Reference: ${payment.transactionReference}`);
    }

    doc.moveDown();
    doc.text(`Recorded By: ${payment.recordedBy?.email ?? 'System'}`);
    doc.moveDown(2);
    doc.text('Thank you for your payment.', {
      align: 'center',
    });

    doc.end();
  }

  async verifyReceipt(receiptNumber: string) {
    const payment = await this.prisma.payment.findUnique({
      where: {
        receiptNumber,
      },
      include: {
        member: true,
      },
    });

    if (!payment) {
      return {
        valid: false,
      };
    }

    return {
      valid: true,
      receiptNumber,
      member: `${payment.member.firstName} ${payment.member.lastName}`,
      amount: payment.amount,
      paymentDate: payment.paymentDate,
    };
  }

  async create(dto: CreatePaymentDto, userId: string) {
    const year = new Date().getFullYear();
    const count = await this.prisma.payment.count();
    const prefix =
      (await this.settingsService.getValue('RECEIPT_PREFIX')) ?? 'EINS';
    const receiptNumber = `${prefix}-${year}-${String(count + 1).padStart(6, '0')}`;

    const payment = await this.prisma.payment.create({
      data: {
        ...dto,
        receiptNumber,
        recordedById: userId,
      },
    });

    const member = await this.prisma.member.findUnique({
      where: {
        id: dto.memberId,
      },
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    await this.auditLogs.createLog(
      'CREATE',
      'PAYMENT',
      userId,
      payment.id,
      `Recorded payment of ${payment.amount.toString()}`,
    );

    return payment;
  }

  async findAll(filters: PaymentFilterDto) {
    const where: Prisma.PaymentWhereInput = {};
    const { page = 1, limit = 20, search } = filters;

    if (search) {
      const parts = search.trim().split(/\s+/);

      where.OR = [
        {
          receiptNumber: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          transactionReference: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          purpose: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          member: {
            firstName: {
              contains: search,
              mode: 'insensitive',
            },
          },
        },
        {
          member: {
            lastName: {
              contains: search,
              mode: 'insensitive',
            },
          },
        },
        {
          member: {
            indexNumber: {
              contains: search,
              mode: 'insensitive',
            },
          },
        },
      ];

      if (parts.length >= 2) {
        where.OR.push({
          member: {
            AND: [
              {
                firstName: {
                  contains: parts[0],
                  mode: 'insensitive',
                },
              },
              {
                lastName: {
                  contains: parts.slice(1).join(' '),
                  mode: 'insensitive',
                },
              },
            ],
          },
        });
      }
    }

    if (filters.paymentType) {
      where.paymentType = filters.paymentType;
    }

    if (filters.paymentMethod) {
      where.paymentMethod = filters.paymentMethod;
    }

    if (filters.paymentStatus) {
      where.paymentStatus = filters.paymentStatus;
    }

    if (filters.paymentChannel) {
      where.paymentChannel = filters.paymentChannel;
    }

    if (filters.memberId) {
      where.memberId = filters.memberId;
    }

    if (filters.startDate || filters.endDate) {
      where.paymentDate = {};

      if (filters.startDate) {
        where.paymentDate.gte = new Date(filters.startDate);
      }

      if (filters.endDate) {
        where.paymentDate.lte = new Date(filters.endDate);
      }
    }

    const [data, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,

        skip: (page - 1) * limit,
        take: limit,

        include: {
          member: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              indexNumber: true,
              department: true,
              programme: true,
              level: true,
            },
          },

          recordedBy: {
            select: {
              id: true,
              email: true,
              role: true,
            },
          },
        },

        orderBy: {
          paymentDate: 'desc',
        },
      }),

      this.prisma.payment.count({
        where,
      }),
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

  async getSummary() {
    const totalPayments = await this.prisma.payment.count();

    const payments = await this.prisma.payment.findMany({
      select: {
        amount: true,
        paymentType: true,
        paymentDate: true,
      },
    });

    const totalRevenue = payments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0,
    );

    const duesRevenue = payments
      .filter((payment) => payment.paymentType === 'DUES')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    const donationRevenue = payments
      .filter((payment) => payment.paymentType === 'DONATION')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    const thisMonth = payments
      .filter((payment) => {
        const date = new Date(payment.paymentDate);

        return (
          date.getMonth() === currentMonth && date.getFullYear() === currentYear
        );
      })
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    return {
      totalPayments,
      totalRevenue,
      duesRevenue,
      donationRevenue,
      thisMonth,
      payments,
    };
  }
}
