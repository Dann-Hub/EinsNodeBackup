import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentFilterDto } from './dto/payment-filter.dto';
import { Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SettingsService } from '../settings/settings.service';
import { MembersService } from '../members/members.service';
import PDFDocument from 'pdfkit';
import { Response } from 'express';
import * as path from 'path';
import * as fs from 'fs';
import * as QRCode from 'qrcode';
import { DuesConfigService } from '../dues-config/dues-config.service';
import { PaymentStatus } from '@prisma/client';
import { Request } from 'express';

// 1. Define the payload for strict typing
export type ActiveUserPayload = {
  id: string;
  email: string;
  name?: string;
  role?: string;
};

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly settingsService: SettingsService,
    private readonly membersService: MembersService,
    private readonly duesConfigService: DuesConfigService,
  ) {}

  async generateReceipt(identifier: string, res: Response) {
    // --- REFACTORED: Search by Member's Index or Reference Number ---
    const payment = await this.prisma.payment.findFirst({
      where: {
        member: {
          OR: [{ indexNumber: identifier }, { referenceNumber: identifier }],
        },
      },
      // CRITICAL: Since a member can have multiple payments,
      // we must sort by date to grab their most recent one!
      orderBy: {
        paymentDate: 'desc',
      },
      include: {
        member: true,
        recordedBy: true,
      },
    });

    if (!payment) {
      throw new NotFoundException(
        `No payment history found for student with identifier: ${identifier}`,
      );
    }

    // 1. Fetch Organization Info from SettingsService
    const [associationName, address, phone, email, website] = await Promise.all(
      [
        this.settingsService.get('ASSOCIATION_NAME'),
        this.settingsService.get('ADDRESS'),
        this.settingsService.get('PHONE'),
        this.settingsService.get('EMAIL'),
        this.settingsService.get('WEBSITE'),
      ],
    );

    // 2. Fetch the Active Academic Year from DuesConfigService!
    let currentAcademicYear = 'N/A';
    try {
      const activeDues = await this.duesConfigService.getActive();
      currentAcademicYear = activeDues.year;
    } catch {
      // Safe fallback just in case an admin hasn't activated a year yet
      currentAcademicYear = new Date().getFullYear().toString();
    }

    const orgName = associationName?.value ?? 'EINS ASSOCIATION';
    const orgAddress = address?.value ?? 'Sunyani, Ghana';
    const orgPhone = phone?.value ?? '+233XXXXXXXXX';
    const orgEmail = email?.value ?? 'info@eins.org';
    const orgWebsite = website?.value ?? 'www.eins.org';

    // ... (The rest of your PDFKit drawing logic remains exactly the same below this line!)
    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=receipt-${payment.receiptNumber ?? payment.id}.pdf`,
    );

    doc.pipe(res);

    // Watermark
    doc.save();
    doc.rotate(-45, {
      origin: [300, 400],
    });

    doc.fillColor('#F0F0F0');
    doc.fontSize(60);
    doc.text(orgName, 50, 350, {
      align: 'center',
    });
    doc.restore();
    doc.fillColor('black');

    // ==========================
    // Logo
    // ==========================

    const logoPath = path.join(process.cwd(), 'assets', 'logo.jpg');

    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, 50, 40, {
        width: 70,
      });
    }

    // ==========================
    // Header
    // ==========================

    doc.fontSize(22);
    doc.text(orgName, 140, 45);
    doc.fontSize(10);
    doc.text(orgAddress, 140, 72);
    doc.text(`Phone: ${orgPhone}`, 140, 87);
    doc.text(`Email: ${orgEmail}`, 140, 102);
    doc.text(orgWebsite, 140, 117);
    doc.moveTo(50, 140).lineTo(550, 140).stroke();
    doc.moveDown(3);
    doc.fontSize(18);
    doc.text('OFFICIAL PAYMENT RECEIPT', {
      align: 'center',
    });

    doc.moveDown();

    // ==========================
    // Payment Details
    // ==========================

    doc.fontSize(12);

    // ==========================
    // QR Verification
    // ==========================

    const receiptNo = payment.receiptNumber ?? payment.id;
    doc.fontSize(12);
    doc.text(`Receipt Number: ${receiptNo}`);
    doc.text(`Academic Year: ${currentAcademicYear}`);
    doc.text(`Name: ${payment.member.firstName} ${payment.member.lastName}`);
    doc.text(
      `Index/Ref Number: ${payment.member.indexNumber || payment.member.referenceNumber || 'N/A'}`,
    );
    doc.text(`Department: ${payment.member.department ?? 'N/A'}`);
    doc.text(`Programme: ${payment.member.programme ?? 'N/A'}`);
    doc.text(`Level: ${payment.member.level ?? 'N/A'}`);
    doc.moveDown();
    doc.text(`Amount Paid: GHS ${Number(payment.amount).toFixed(2)}`);
    doc.text(`Payment Type: ${payment.paymentType}`);
    doc.text(`Payment Method: ${payment.paymentMethod}`);
    doc.text(`Payment Status: ${payment.paymentStatus}`);
    doc.text(`Payment Date: ${payment.paymentDate.toLocaleDateString()}`);

    if (payment.transactionReference) {
      doc.text(`Transaction Reference: ${payment.transactionReference}`);
    }

    doc.moveDown();
    doc.text(`Recorded By: ${payment.recordedBy?.email ?? 'System'}`, {
      align: 'center',
    });

    // ==========================
    // QR Verification Section
    // ==========================

    doc.moveDown(2);

    const verificationUrl =
      `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}` +
      `/verify-receipt/${receiptNo}`;

    const qrBuffer = await QRCode.toBuffer(verificationUrl);
    const qrSize = 120;
    const boxWidth = 220;
    const boxHeight = 190;
    const boxX = (doc.page.width - boxWidth) / 2;
    const boxY = doc.y;

    // Verification Box
    doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 5).stroke();

    // Title
    doc.fontSize(11);
    doc.text('RECEIPT VERIFICATION', boxX, boxY + 10, {
      width: boxWidth,
      align: 'center',
    });

    // Center QR Code
    const qrX = boxX + (boxWidth - qrSize) / 2;

    doc.image(qrBuffer, qrX, boxY + 35, {
      width: qrSize,
    });

    // Verification Text
    doc.fontSize(10);
    doc.text('Scan to verify receipt', boxX, boxY + 160, {
      width: boxWidth,
      align: 'center',
    });

    doc.fontSize(9);
    doc.text(receiptNo, boxX, boxY + 175, {
      width: boxWidth,
      align: 'center',
    });

    // ==========================
    // Footer
    // ==========================

    doc.moveDown();
    doc.fontSize(12);
    doc.text('Thank you for your payment.', {
      align: 'left',
    });

    doc.moveDown(0.5);
    doc.fontSize(10);
    doc.text('This receipt serves as official proof of payment.', {
      align: 'left',
    });

    doc.moveDown(0.5);
    doc.text(`${orgName}`, {
      align: 'left',
    });

    doc.text(`${orgPhone} | ${orgEmail}`, {
      align: 'left',
    });

    doc.text(orgWebsite, {
      align: 'left',
    });

    doc.moveDown(0.5);
    doc.text(`Generated on ${new Date().toLocaleString()}`, {
      align: 'left',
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

  // 2. Updated signature to accept the active user
  async create(
    dto: CreatePaymentDto,
    activeUser: ActiveUserPayload,
    req?: Request,
  ) {
    const member = await this.membersService.findOne(dto.memberIdentifier);
    const activeDues = await this.duesConfigService.getActive();
    const payment = await this.prisma.$transaction(async (tx) => {
      let calculatedStatus: PaymentStatus = PaymentStatus.PARTIAL;

      if (dto.paymentType === 'DUES') {
        const isNewMember = member.level === '100';
        const expectedAmount = isNewMember
          ? Number(activeDues.newMemberDues)
          : Number(activeDues.continuingMemberDues);

        const previousPayments = await tx.payment.aggregate({
          where: {
            memberId: member.id,
            paymentType: 'DUES',
          },
          _sum: { amount: true },
        });

        const totalPaidSoFar = Number(previousPayments._sum.amount || 0);
        const newTotal = totalPaidSoFar + Number(dto.amount);

        if (newTotal >= expectedAmount) {
          calculatedStatus = PaymentStatus.FULL;
        }
      } else {
        calculatedStatus = PaymentStatus.FULL;
      }

      const year = new Date().getFullYear();
      const paymentCount = await tx.payment.count();
      const receiptNumber = `SRC-${year}-${String(paymentCount + 1).padStart(6, '0')}`;

      return tx.payment.create({
        data: {
          amount: dto.amount,
          paymentType: dto.paymentType,
          paymentMethod: dto.paymentMethod,
          paymentStatus: calculatedStatus,
          paymentChannel: dto.paymentChannel,
          purpose: dto.purpose,
          transactionReference: dto.transactionReference,
          notes: dto.notes,
          receiptNumber,
          memberId: member.id,
          recordedById: activeUser.id, // 3. Use activeUser.id for the database relation
        },
      });
    });

    // 4. Safely fire the audit log using the active user
    void this.auditLogs
      .createLog(
        'CREATE',
        'PAYMENT',
        activeUser,
        payment.id,
        `Recorded payment of GHS ${Number(payment.amount).toFixed(2)} for ${member.indexNumber || member.referenceNumber}. Status: ${payment.paymentStatus}`,
        undefined, // snapshots (6th)
        req, // network context (7th)
      )
      .catch((err) => console.error('Audit Log failed:', err));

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
        // --- ADD THIS NEW BLOCK ---
        {
          member: {
            referenceNumber: {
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
              referenceNumber: true,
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
    // Determine the date range for "This Month"
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );

    // Use Prisma's aggregation API to calculate sums directly in the database
    // This is significantly faster and uses less server memory than fetching all records
    const [
      totalPayments,
      totalRevenueResult,
      duesRevenueResult,
      donationRevenueResult,
      thisMonthResult,
    ] = await Promise.all([
      this.prisma.payment.count(),

      this.prisma.payment.aggregate({
        _sum: { amount: true },
      }),

      this.prisma.payment.aggregate({
        where: { paymentType: 'DUES' },
        _sum: { amount: true },
      }),

      this.prisma.payment.aggregate({
        where: { paymentType: 'DONATION' },
        _sum: { amount: true },
      }),

      this.prisma.payment.aggregate({
        where: {
          paymentDate: {
            gte: startOfMonth,
            lte: endOfMonth,
          },
        },
        _sum: { amount: true },
      }),
    ]);

    return {
      totalPayments,
      totalRevenue: Number(totalRevenueResult._sum.amount ?? 0),
      duesRevenue: Number(duesRevenueResult._sum.amount ?? 0),
      donationRevenue: Number(donationRevenueResult._sum.amount ?? 0),
      thisMonth: Number(thisMonthResult._sum.amount ?? 0),
    };
  }
}
