import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentFilterDto } from './dto/payment-filter.dto';
import { Prisma, PaymentStatus } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SettingsService } from '../settings/settings.service';
import { MembersService } from '../members/members.service';
import { DuesConfigService } from '../dues-config/dues-config.service';
import { Response, Request } from 'express';
import { Workbook } from 'exceljs';
import * as path from 'path';
import * as fs from 'fs';
import * as QRCode from 'qrcode';
import PDFDocument from 'pdfkit';

// --- TYPES & INTERFACES ---
export type ActiveUserPayload = {
  id: string;
  email: string;
  userName?: string | null;
  role?: string;
};

interface PaymentReportRow {
  receipt: string;
  date: string;
  name: string;
  identifier: string | null;
  type: string;
  amount: string;
  status: string;
  method: string;
}

interface ExcelPaymentRow {
  rowNumber: number;
  identifier: string;
  amount: number;
  type: string;
  method: string;
  paymentChannel: string;
  reference: string | null;
}

interface ExcelValueObject {
  text?: string | number;
  result?: string | number;
  richText?: Array<{ text: string }>;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly settingsService: SettingsService,
    private readonly membersService: MembersService,
    private readonly duesConfigService: DuesConfigService,
  ) {}

  // --- PRIVATE HELPERS ---

  /**
   * Safe string extraction from Excel cells
   */
  private getSafeString(val: unknown): string {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string') return val.trim();
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    if (typeof val === 'object') {
      const obj = val as ExcelValueObject;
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

  /**
   * Dynamic price lookup from active Dues Configuration
   */
  private async getExpectedAmount(
    itemName: string,
    tx: Prisma.TransactionClient,
  ): Promise<number | null> {
    const activeConfigs = await tx.billConfiguration.findMany({
      where: { isActive: true },
    });
    const config = activeConfigs.find(
      (c) => c.itemName.trim().toUpperCase() === itemName.trim().toUpperCase(),
    );
    return config ? Number(config.amount) : null;
  }

  /**
   * Centralized filtering logic for findAll and Export
   */
  private buildWhereClause(
    filters: PaymentFilterDto,
  ): Prisma.PaymentWhereInput {
    const where: Prisma.PaymentWhereInput = {};
    const { search } = filters;

    if (search) {
      const searchLower = search.trim();
      where.OR = [
        { receiptNumber: { contains: searchLower, mode: 'insensitive' } },
        {
          transactionReference: { contains: searchLower, mode: 'insensitive' },
        },
        { purpose: { contains: searchLower, mode: 'insensitive' } },
        {
          member: { firstName: { contains: searchLower, mode: 'insensitive' } },
        },
        {
          member: { lastName: { contains: searchLower, mode: 'insensitive' } },
        },
        {
          member: {
            indexNumber: { contains: searchLower, mode: 'insensitive' },
          },
        },
        {
          member: {
            referenceNumber: { contains: searchLower, mode: 'insensitive' },
          },
        },
      ];

      const parts = searchLower.split(/\s+/);
      if (parts.length >= 2) {
        where.OR.push({
          member: {
            AND: [
              { firstName: { contains: parts[0], mode: 'insensitive' } },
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

    if (filters.paymentType) where.paymentType = filters.paymentType;
    if (filters.paymentMethod) where.paymentMethod = filters.paymentMethod;
    if (filters.paymentStatus) where.paymentStatus = filters.paymentStatus;
    if (filters.paymentChannel) where.paymentChannel = filters.paymentChannel;
    if (filters.memberId) where.memberId = filters.memberId;

    if (filters.startDate || filters.endDate) {
      where.paymentDate = {};
      if (filters.startDate)
        where.paymentDate.gte = new Date(filters.startDate);
      if (filters.endDate) where.paymentDate.lte = new Date(filters.endDate);
    }

    return where;
  }

  // --- CORE METHODS ---

  async create(
    dto: CreatePaymentDto,
    activeUser: ActiveUserPayload,
    req?: Request,
  ) {
    const member = await this.membersService.findOne(dto.memberIdentifier);

    const payment = await this.prisma.$transaction(async (tx) => {
      let calculatedStatus: PaymentStatus = PaymentStatus.FULL;
      const expectedAmount = await this.getExpectedAmount(dto.paymentType, tx);

      if (expectedAmount !== null) {
        const aggregate = await tx.payment.aggregate({
          where: { memberId: member.id, paymentType: dto.paymentType },
          _sum: { amount: true },
        });

        const totalPaidSoFar = Number(aggregate._sum.amount || 0);
        const newTotal = totalPaidSoFar + Number(dto.amount);
        calculatedStatus =
          newTotal >= expectedAmount
            ? PaymentStatus.FULL
            : PaymentStatus.PARTIAL;
      }

      const now = new Date();
      const month = (now.getMonth() + 1).toString().padStart(2, '0');
      const year = now.getFullYear();
      const paymentCount = await tx.payment.count();
      const receiptNumber = `${month}-${String(paymentCount + 1).padStart(6, '0')}-${year}`;

      return tx.payment.create({
        data: {
          amount: dto.amount,
          paymentType: dto.paymentType,
          paymentMethod: dto.paymentMethod,
          paymentStatus: calculatedStatus,
          paymentChannel: dto.paymentChannel || 'OFFLINE',
          purpose: dto.purpose || `Payment for ${dto.paymentType}`,
          transactionReference: dto.transactionReference,
          notes: dto.notes,
          receiptNumber,
          memberId: member.id,
          recordedById: activeUser.id,
        },
      });
    });

    void this.auditLogs
      .createLog(
        'CREATE',
        'PAYMENT',
        activeUser,
        payment.id,
        `Recorded ${payment.paymentType} (GHS ${Number(payment.amount).toFixed(2)}) for ${member.indexNumber || member.referenceNumber}.`,
        undefined,
        req,
      )
      .catch((e) => console.error(e));

    return payment;
  }

  async findAll(filters: PaymentFilterDto) {
    const where = this.buildWhereClause(filters);
    const { page = 1, limit = 20 } = filters;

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
          recordedBy: { select: { id: true, email: true, role: true } },
        },
        orderBy: { paymentDate: 'desc' },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getSummary() {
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

    const [totalPayments, totalRev, duesRev, donationRev, thisMonthRev] =
      await Promise.all([
        this.prisma.payment.count(),
        this.prisma.payment.aggregate({ _sum: { amount: true } }),
        this.prisma.payment.aggregate({
          where: { paymentType: { contains: 'DUES', mode: 'insensitive' } },
          _sum: { amount: true },
        }),
        this.prisma.payment.aggregate({
          where: { paymentType: { contains: 'DONATION', mode: 'insensitive' } },
          _sum: { amount: true },
        }),
        this.prisma.payment.aggregate({
          where: { paymentDate: { gte: startOfMonth, lte: endOfMonth } },
          _sum: { amount: true },
        }),
      ]);

    return {
      totalPayments,
      totalRevenue: Number(totalRev._sum.amount ?? 0),
      duesRevenue: Number(duesRev._sum.amount ?? 0),
      donationRevenue: Number(donationRev._sum.amount ?? 0),
      thisMonth: Number(thisMonthRev._sum.amount ?? 0),
    };
  }

  async exportPaymentsToExcel(
    res: Response,
    filters: PaymentFilterDto,
    exportType: 'all' | 'full' | 'partial' | 'none' | 'debtors',
  ) {
    const where = this.buildWhereClause(filters);
    if (exportType === 'full') where.paymentStatus = 'FULL';
    if (exportType === 'partial') where.paymentStatus = 'PARTIAL';

    const workbook = new Workbook();
    const worksheet = workbook.addWorksheet('Payments Report');
    worksheet.columns = [
      { header: 'Receipt No', key: 'receipt', width: 15 },
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Member Name', key: 'name', width: 25 },
      { header: 'Identifier', key: 'identifier', width: 20 },
      { header: 'Item Type', key: 'type', width: 20 },
      { header: 'Amount (GHS)', key: 'amount', width: 15 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Method', key: 'method', width: 15 },
    ];
    worksheet.getRow(1).font = { bold: true };

    let reportData: PaymentReportRow[] = [];

    if (['all', 'full', 'partial'].includes(exportType)) {
      const payments = await this.prisma.payment.findMany({
        where,
        include: { member: true },
        orderBy: { paymentDate: 'desc' },
      });
      reportData = payments.map((p) => ({
        receipt: p.receiptNumber ?? 'N/A',
        date: p.paymentDate.toLocaleDateString(),
        name: `${p.member.firstName} ${p.member.lastName}`,
        identifier: p.member.indexNumber || p.member.referenceNumber,
        type: p.paymentType,
        amount: Number(p.amount).toFixed(2),
        status: p.paymentStatus,
        method: p.paymentMethod,
      }));
    } else if (exportType === 'none') {
      const targetType = filters.paymentType || 'DUES';
      const members = await this.prisma.member.findMany({
        where: {
          payments: {
            none: {
              paymentType: { contains: targetType, mode: 'insensitive' },
            },
          },
        },
      });
      reportData = members.map((m) => ({
        receipt: 'N/A',
        date: 'N/A',
        name: `${m.firstName} ${m.lastName}`,
        identifier: m.indexNumber || m.referenceNumber,
        type: targetType,
        amount: '0.00',
        status: 'UNPAID',
        method: 'N/A',
      }));
    } else if (exportType === 'debtors') {
      const activeConfigs = await this.prisma.billConfiguration.findMany({
        where: { isActive: true },
      });
      const members = await this.prisma.member.findMany({
        include: { payments: true },
      });

      members.forEach((m) => {
        activeConfigs.forEach((config) => {
          const totalPaid = m.payments
            .filter(
              (p) =>
                p.paymentType.toUpperCase() === config.itemName.toUpperCase(),
            )
            .reduce((sum, p) => sum + Number(p.amount), 0);
          if (totalPaid < Number(config.amount)) {
            reportData.push({
              receipt: 'N/A',
              date: 'N/A',
              name: `${m.firstName} ${m.lastName}`,
              identifier: m.indexNumber || m.referenceNumber,
              type: config.itemName,
              amount: totalPaid.toFixed(2),
              status: `OWES: ${(Number(config.amount) - totalPaid).toFixed(2)}`,
              method: 'N/A',
            });
          }
        });
      });
    }

    worksheet.addRows(reportData);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=Payments_${exportType}.xlsx`,
    );
    await workbook.xlsx.write(res);
    res.end();
  }

  async processBulkUpload(
    fileBuffer: Buffer,
    activeUser: ActiveUserPayload,
    req: Request,
  ) {
    const workbook = new Workbook();
    await workbook.xlsx.load(fileBuffer as any);
    const worksheet = workbook.getWorksheet(1);
    if (!worksheet) throw new BadRequestException('Invalid worksheet.');

    const results = { successful: 0, failed: 0, errors: [] as string[] };
    const rows: ExcelPaymentRow[] = [];

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        const identifier = this.getSafeString(row.getCell(1).value);
        const amount = Number(row.getCell(2).value);
        if (identifier && !isNaN(amount)) {
          rows.push({
            rowNumber,
            identifier,
            amount,
            type: this.getSafeString(row.getCell(3).value) || 'DUES',
            method: this.getSafeString(row.getCell(4).value) || 'CASH',
            paymentChannel:
              this.getSafeString(row.getCell(6).value) || 'OFFLINE',
            reference: this.getSafeString(row.getCell(5).value) || null,
          });
        }
      }
    });

    await this.prisma.$transaction(async (tx) => {
      for (const data of rows) {
        try {
          const member = await tx.member.findFirst({
            where: {
              OR: [
                { indexNumber: data.identifier },
                { referenceNumber: data.identifier },
              ],
            },
          });
          if (!member) {
            results.failed++;
            results.errors.push(
              `Row ${data.rowNumber}: Member ${data.identifier} not found.`,
            );
            continue;
          }

          let status: PaymentStatus = PaymentStatus.FULL;
          const expected = await this.getExpectedAmount(data.type, tx);
          if (expected !== null) {
            const prev = await tx.payment.aggregate({
              where: { memberId: member.id, paymentType: data.type },
              _sum: { amount: true },
            });
            status =
              Number(prev._sum.amount || 0) + data.amount >= expected
                ? PaymentStatus.FULL
                : PaymentStatus.PARTIAL;
          }

          const count = await tx.payment.count();
          const receipt = `${(new Date().getMonth() + 1).toString().padStart(2, '0')}-${String(count + 1).padStart(6, '0')}-${new Date().getFullYear()}`;

          await tx.payment.create({
            data: {
              amount: data.amount,
              paymentType: data.type,
              paymentMethod: data.method,
              paymentStatus: status,
              paymentChannel: data.paymentChannel,
              transactionReference: data.reference,
              receiptNumber: receipt,
              memberId: member.id,
              recordedById: activeUser.id,
              notes: 'Bulk Uploaded',
            },
          });
          results.successful++;
        } catch (err) {
          results.failed++;
          // Safely extract the error message
          const errorMessage =
            err instanceof Error ? err.message : 'Unknown internal error';

          // Actually use the error message in your response!
          results.errors.push(`Row ${data.rowNumber}: ${errorMessage}`);
        }
      }
    });

    void this.auditLogs
      .createLog(
        'CREATE',
        'PAYMENT',
        activeUser,
        'BULK_UPLOAD',
        `Processed ${results.successful} records.`,
        undefined,
        req,
      )
      .catch((e) => console.error(e));
    return results;
  }

  // --- PDF RECEIPT (REMAINS SAME AS PREVIOUS TURN) ---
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
    const p = await this.prisma.payment.findUnique({
      where: { receiptNumber },
      include: { member: true },
    });
    return p
      ? {
          valid: true,
          receiptNumber,
          member: `${p.member.firstName} ${p.member.lastName}`,
          amount: p.amount,
          date: p.paymentDate,
        }
      : { valid: false };
  }
}
