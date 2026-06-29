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
import { AcademicYearsService } from 'src/academic-years/academic-years.service';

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
  academicYear: string;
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
    private readonly academicYearsService: AcademicYearsService,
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
    academicYear: string,
    tx: Prisma.TransactionClient,
  ): Promise<number | null> {
    const config = await tx.billConfiguration.findFirst({
      where: {
        itemName: { equals: itemName.trim(), mode: 'insensitive' },
        year: { equals: academicYear.trim(), mode: 'insensitive' },
      },
    });
    return config ? Number(config.amount) : null;
  }

  /**
   * Centralized filtering logic for findAll and Export
   */
  private buildWhereClause(
    filters: PaymentFilterDto,
  ): Prisma.PaymentWhereInput {
    const where: any = {};

    // 1. Direct Payment Filters
    if (filters.search?.trim()) {
      const s = filters.search.trim();
      where.OR = [
        { receiptNumber: { contains: s, mode: 'insensitive' } },
        { transactionReference: { contains: s, mode: 'insensitive' } },
        { member: { firstName: { contains: s, mode: 'insensitive' } } },
        { member: { lastName: { contains: s, mode: 'insensitive' } } },
        { member: { indexNumber: { contains: s, mode: 'insensitive' } } },
      ];
    }

    if (filters.academicYear?.trim())
      where.academicYear = filters.academicYear.trim();
    if (filters.paymentType?.trim())
      where.paymentType = filters.paymentType.trim();
    if (filters.paymentStatus) where.paymentStatus = filters.paymentStatus;

    // 2. NESTED Member Filters (Level, Dept, Programme)
    // We initialize the member object only if one of these filters exists
    if (filters.level || filters.department || filters.programme) {
      where.member = {};
      if (filters.level) where.member.level = filters.level;
      if (filters.department)
        where.member.department = {
          contains: filters.department,
          mode: 'insensitive',
        };
      if (filters.programme)
        where.member.programme = {
          contains: filters.programme,
          mode: 'insensitive',
        };
    }

    // 3. Date Range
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
      // 1. Find the expected amount for the SPECIFIC year and item name
      const expectedAmount = await this.getExpectedAmount(
        dto.paymentType,
        dto.academicYear,
        tx,
      );

      if (expectedAmount === null) {
        throw new BadRequestException(
          `No billing configuration found for "${dto.paymentType}" in academic year ${dto.academicYear}.`,
        );
      }

      // 2. Calculate current status based on history for THIS year and THIS item
      let calculatedStatus: PaymentStatus = PaymentStatus.PARTIAL;

      const aggregate = await tx.payment.aggregate({
        where: {
          memberId: member.id,
          paymentType: dto.paymentType,
          academicYear: dto.academicYear, // Ensure your schema has this field or uses it in purpose
        },
        _sum: { amount: true },
      });

      const totalPaidForThisYearItem = Number(aggregate._sum.amount || 0);
      const totalAfterThisPayment =
        totalPaidForThisYearItem + Number(dto.amount);

      if (totalAfterThisPayment >= expectedAmount) {
        calculatedStatus = PaymentStatus.FULL;
      }

      // 3. Generate Receipt Number
      const now = new Date();
      const month = (now.getMonth() + 1).toString().padStart(2, '0');
      const year = now.getFullYear();
      const paymentCount = await tx.payment.count();
      const receiptNumber = `${month}-${String(paymentCount + 1).padStart(6, '0')}-${year}`;

      // 4. Create the Payment record
      return tx.payment.create({
        data: {
          amount: dto.amount,
          paymentType: dto.paymentType,
          academicYear: dto.academicYear, // IMPORTANT: Save the year target
          paymentMethod: dto.paymentMethod,
          paymentStatus: calculatedStatus,
          paymentChannel: dto.paymentChannel || 'OFFLINE',
          purpose:
            dto.purpose ||
            `Payment for ${dto.paymentType} (${dto.academicYear})`,
          transactionReference: dto.transactionReference,
          notes: dto.notes,
          receiptNumber,
          memberId: member.id,
          recordedById: activeUser.id,
        },
      });
    });

    // Audit and Receipt generation logic remains...
    void this.auditLogs
      .createLog(
        'CREATE',
        'PAYMENT',
        activeUser,
        payment.id,
        `Recorded ${payment.paymentType} for ${dto.academicYear} (GHS ${Number(payment.amount).toFixed(2)}) for ${member.indexNumber || member.referenceNumber}.`,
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
              otherNames: true,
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
      data, // This will now contain the academicYear field for each payment
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getSummary() {
    const now = new Date();
    const currentYear = now.getFullYear();

    // 1. Calculate the "Academic Year" Range (Starting June 1st)
    // If current month is Jan-May (0-4), the academic year started June last year.
    // If current month is June-Dec (5-11), the academic year started June this year.
    const startYear = now.getMonth() >= 5 ? currentYear : currentYear - 1;

    const academicYearStart = new Date(startYear, 5, 1); // June 1st
    const academicYearEnd = new Date(startYear + 1, 4, 31, 23, 59, 59, 999); // May 31st

    // 2. Fetch all configured items from Dues Config to know what to aggregate
    const configs = await this.prisma.billConfiguration.findMany({
      select: { itemName: true },
      distinct: ['itemName'],
    });
    const configItemNames = configs.map((c) => c.itemName);

    // 3. Perform General Aggregates
    const [totalPayments, totalRev, currentAcademicYearRev] = await Promise.all(
      [
        this.prisma.payment.count(),
        this.prisma.payment.aggregate({
          _sum: { amount: true },
        }),
        this.prisma.payment.aggregate({
          where: {
            paymentDate: {
              gte: academicYearStart,
              lte: academicYearEnd,
            },
          },
          _sum: { amount: true },
        }),
      ],
    );

    // 4. Dynamic Grouping by Payment Type
    // This aggregates totals for every type of payment currently in the system
    const typeBreakdown = await this.prisma.payment.groupBy({
      by: ['paymentType'],
      _sum: { amount: true },
    });

    // 5. Format the breakdown into a clean object
    // We separate configured dues items from other types (like donations)
    const duesRevenue = {};
    let donationRevenue = 0;

    typeBreakdown.forEach((item) => {
      const amount = Number(item._sum.amount ?? 0);

      // Check if this item exists in our Dues Configuration
      const isConfiguredDue = configItemNames.some(
        (name) => name.toLowerCase() === item.paymentType.toLowerCase(),
      );

      if (isConfiguredDue) {
        duesRevenue[item.paymentType] = amount;
      } else if (item.paymentType.toUpperCase() === 'DONATION') {
        donationRevenue = amount;
      }
    });

    // Calculate total for all "Dues" categories combined
    const totalDuesCollected = Object.values(duesRevenue).reduce(
      (acc: number, cur: number) => acc + cur,
      0,
    );

    return {
      totalPayments,
      totalRevenue: Number(totalRev._sum.amount ?? 0),
      academicYearRevenue: Number(currentAcademicYearRev._sum.amount ?? 0),
      academicYearLabel: `${startYear}/${startYear + 1}`,
      totalDuesCollected,
      duesBreakdown: duesRevenue, // Returns { "Dues": 500, "Shirt": 200, ... }
      donationRevenue,
    };
  }

  async exportPaymentsToExcel(
    res: Response,
    filters: PaymentFilterDto,
    exportType: 'all' | 'full' | 'partial' | 'none' | 'debtors',
  ) {
    const where = this.buildWhereClause(filters);

    // Specific status filtering for Excel types
    if (exportType === 'full') where.paymentStatus = 'FULL';
    if (exportType === 'partial') where.paymentStatus = 'PARTIAL';

    const workbook = new Workbook();
    const worksheet = workbook.addWorksheet('Payments Report');

    // 1. Updated Columns to include Academic Year
    worksheet.columns = [
      { header: 'Receipt No', key: 'receipt', width: 15 },
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Member Name', key: 'name', width: 25 },
      { header: 'Identifier', key: 'identifier', width: 20 },
      { header: 'Academic Year', key: 'academicYear', width: 15 }, // New Column
      { header: 'Item Type', key: 'type', width: 20 },
      { header: 'Amount Paid (GHS)', key: 'amount', width: 18 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Method', key: 'method', width: 15 },
    ];
    worksheet.getRow(1).font = { bold: true };

    let reportData: any[] = [];

    // 2. Logic for Paid Records (All, Full, Partial)
    if (['all', 'full', 'partial'].includes(exportType)) {
      const payments = await this.prisma.payment.findMany({
        where,
        include: { member: true },
        orderBy: { paymentDate: 'desc' },
      });
      reportData = payments.map((p) => ({
        receipt: p.receiptNumber ?? 'N/A',
        date: p.paymentDate.toLocaleDateString(),
        name: `${p.member.firstName} ${p.member.otherNames} ${p.member.lastName}`,
        identifier: p.member.indexNumber || p.member.referenceNumber,
        academicYear: p.academicYear, // Mapping the new field
        type: p.paymentType,
        amount: Number(p.amount).toFixed(2),
        status: p.paymentStatus,
        method: p.paymentMethod,
      }));
    }

    // 3. Logic for Unpaid Records (None)
    else if (exportType === 'none') {
      const targetType = filters.paymentType || 'DUES';
      // If no year is filtered, we target the currently active academic year
      const targetYear =
        filters.academicYear || (await this.duesConfigService.getActive()).year;

      const members = await this.prisma.member.findMany({
        where: {
          payments: {
            none: {
              paymentType: { equals: targetType, mode: 'insensitive' },
              academicYear: targetYear, // Only check for this specific year
            },
          },
        },
      });
      reportData = members.map((m) => ({
        receipt: 'N/A',
        date: 'N/A',
        name: `${m.firstName} ${m.otherNames} ${m.lastName}`,
        identifier: m.indexNumber || m.referenceNumber,
        academicYear: targetYear,
        type: targetType,
        amount: '0.00',
        status: 'UNPAID',
        method: 'N/A',
      }));
    }

    // 4. Logic for Debtors (Partial Payers)
    else if (exportType === 'debtors') {
      // Determine which configurations to check against
      const configsWhere: any = { isActive: true };
      if (filters.academicYear) configsWhere.year = filters.academicYear;

      const billingConfigs = await this.prisma.billConfiguration.findMany({
        where: configsWhere,
      });

      const members = await this.prisma.member.findMany({
        include: { payments: true },
      });

      members.forEach((m) => {
        billingConfigs.forEach((config) => {
          // Calculate sum of payments for THIS SPECIFIC ITEM in THIS SPECIFIC YEAR
          const totalPaid = m.payments
            .filter(
              (p) =>
                p.paymentType.toLowerCase() === config.itemName.toLowerCase() &&
                p.academicYear === config.year,
            )
            .reduce((sum, p) => sum + Number(p.amount), 0);

          if (totalPaid < Number(config.amount)) {
            reportData.push({
              receipt: 'N/A',
              date: 'N/A',
              name: `${m.firstName} ${m.otherNames} ${m.lastName}`,
              identifier: m.indexNumber || m.referenceNumber,
              academicYear: config.year,
              type: config.itemName,
              amount: totalPaid.toFixed(2),
              status: `OWES: ${(Number(config.amount) - totalPaid).toFixed(2)}`,
              method: 'N/A',
            });
          }
        });
      });
    }

    // 5. Generate and Send File
    worksheet.addRows(reportData);

    const fileName = `Financial_Report_${exportType}_${new Date().toISOString().split('T')[0]}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename=${fileName}`);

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

    // Fallback active year
    const activeYearLabel = (await this.duesConfigService.getActive()).year;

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
            reference: this.getSafeString(row.getCell(5).value) || null,
            // AUTOMATICALLY SET TO OFFLINE
            paymentChannel: 'OFFLINE',
            // Academic Year from Column 7 (or Column 6 if you shifted your template)
            academicYear:
              this.getSafeString(row.getCell(7).value) || activeYearLabel,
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

          const expected = await this.getExpectedAmount(
            data.type,
            data.academicYear,
            tx,
          );

          if (expected === null) {
            results.failed++;
            results.errors.push(
              `Row ${data.rowNumber}: No configuration for "${data.type}" in ${data.academicYear}.`,
            );
            continue;
          }

          let status: PaymentStatus = PaymentStatus.PARTIAL;
          const prev = await tx.payment.aggregate({
            where: {
              memberId: member.id,
              paymentType: data.type,
              academicYear: data.academicYear,
            },
            _sum: { amount: true },
          });

          const totalPaidSoFar = Number(prev._sum.amount || 0) + data.amount;
          if (totalPaidSoFar >= expected) {
            status = PaymentStatus.FULL;
          }

          const count = await tx.payment.count();
          const receipt = `${(new Date().getMonth() + 1).toString().padStart(2, '0')}-${String(count + 1).padStart(6, '0')}-${new Date().getFullYear()}`;

          await tx.payment.create({
            data: {
              amount: data.amount,
              paymentType: data.type,
              academicYear: data.academicYear,
              paymentMethod: data.method,
              paymentStatus: status,
              paymentChannel: 'OFFLINE', // Hardcoded for DB safety
              transactionReference: data.reference,
              receiptNumber: receipt,
              memberId: member.id,
              recordedById: activeUser.id,
              notes: 'Bulk Uploaded',
              purpose: `Bulk payment for ${data.type} (${data.academicYear})`,
            },
          });
          results.successful++;
        } catch (err) {
          results.failed++;
          results.errors.push(
            `Row ${data.rowNumber}: ${err instanceof Error ? err.message : 'Unknown error'}`,
          );
        }
      }
    });

    void this.auditLogs
      .createLog(
        'CREATE',
        'PAYMENT',
        activeUser,
        'BULK_UPLOAD',
        `Processed ${results.successful} records. All channels set to OFFLINE.`,
        undefined,
        req,
      )
      .catch(console.error);

    return results;
  }

  async generateReceipt(identifier: string, res: Response) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        member: {
          OR: [{ indexNumber: identifier }, { referenceNumber: identifier }],
        },
      },
      orderBy: { paymentDate: 'desc' },
      include: {
        member: true,
        recordedBy: true,
      },
    });

    if (!payment) {
      throw new NotFoundException(
        `No payment history found for: ${identifier}`,
      );
    }

    const [associationName, address, phone, email, website] = await Promise.all(
      [
        this.settingsService.get('ASSOCIATION_NAME'),
        this.settingsService.get('ADDRESS'),
        this.settingsService.get('PHONE'),
        this.settingsService.get('EMAIL'),
        this.settingsService.get('WEBSITE'),
      ],
    );

    let currentAcademicYear = 'N/A';
    try {
      const activeYearConfig = await this.academicYearsService.getActive();
      if (activeYearConfig) currentAcademicYear = activeYearConfig.userName;
    } catch (error) {
      currentAcademicYear =
        payment.academicYear || new Date().getFullYear().toString();
    }

    const orgName = associationName?.value ?? 'ASSOCIATION';
    const orgAddress = address?.value ?? '';
    const orgPhone = phone?.value ?? '';
    const orgEmail = email?.value ?? '';
    const orgWebsite = website?.value ?? '';

    // 1. Initialize A5 Document (size: 'A5' is 419.53 x 595.28 points)
    const doc = new PDFDocument({
      size: 'A5',
      margin: 30, // Reduced margin for A5
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename=receipt-${payment.receiptNumber ?? payment.id}.pdf`,
    );

    doc.pipe(res);

    // ==========================
    // Watermark (Adjusted for A5 center)
    // ==========================
    doc.save();
    doc.rotate(-45, { origin: [210, 297] }); // Center of A5
    doc.fillColor('#F0F0F0');
    doc.fontSize(40); // Smaller font for A5
    doc.text(orgName, 0, 280, { align: 'center', width: 420 });
    doc.restore();
    doc.fillColor('black');

    // ==========================
    // Logo (Scaled down)
    // ==========================
    const logoPath = path.join(process.cwd(), 'assets', 'logo.jpg');
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, 30, 30, { width: 50 });
    }

    // ==========================
    // Header (Repositioned)
    // ==========================
    doc.fontSize(14).font('Helvetica-Bold');
    doc.text(orgName, 90, 32);
    doc.fontSize(8).font('Helvetica');
    doc.text(orgAddress, 90, 50);
    doc.text(`Phone: ${orgPhone} | Email: ${orgEmail}`, 90, 60);
    doc.text(orgWebsite, 90, 70);

    doc.moveTo(30, 90).lineTo(390, 90).stroke(); // Line adjusted for A5 width

    doc.moveDown(1);
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('OFFICIAL PAYMENT RECEIPT', { align: 'center' });
    doc.moveDown(0.5);

    // ==========================
    // Payment Details (Condensed for A5)
    // ==========================
    const leftCol = 35;
    const currentY = doc.y;

    doc.fontSize(9).font('Helvetica');
    doc.text(`Receipt No:`, leftCol);
    doc
      .font('Helvetica-Bold')
      .text(payment.receiptNumber ?? payment.id, leftCol + 70, doc.y - 9);

    doc.font('Helvetica').text(`Academic Year:`, leftCol);
    doc
      .font('Helvetica-Bold')
      .text(currentAcademicYear, leftCol + 70, doc.y - 9);

    doc.font('Helvetica').text(`Payer Name:`, leftCol);
    const fullName = `${payment.member.firstName} ${payment.member.otherNames ?? ''} ${payment.member.lastName}`;
    doc
      .font('Helvetica-Bold')
      .text(fullName.toUpperCase(), leftCol + 70, doc.y - 9);

    doc.font('Helvetica').text(`ID Number:`, leftCol);
    doc
      .font('Helvetica-Bold')
      .text(
        payment.member.indexNumber || payment.member.referenceNumber || 'N/A',
        leftCol + 70,
        doc.y - 9,
      );

    doc.font('Helvetica').text(`Programme:`, leftCol);
    doc
      .font('Helvetica-Bold')
      .text(
        `${payment.member.programme ?? 'N/A'} (L${payment.member.level ?? ''})`,
        leftCol + 70,
        doc.y - 9,
      );

    doc.moveDown(0.5);
    doc.rect(30, doc.y, 360, 0.5).fill('#EEEEEE'); // Subtle separator
    doc.moveDown(0.5);

    doc.fillColor('black').font('Helvetica').text(`Payment For:`, leftCol);
    doc
      .font('Helvetica-Bold')
      .text(
        `${payment.paymentType} (${payment.academicYear})`,
        leftCol + 70,
        doc.y - 9,
      );

    doc.font('Helvetica').text(`Amount:`, leftCol);
    doc
      .fontSize(11)
      .text(
        `GHS ${Number(payment.amount).toFixed(2)}`,
        leftCol + 70,
        doc.y - 11,
      );

    doc.fontSize(9).font('Helvetica').text(`Method/Date:`, leftCol);
    doc.text(
      `${payment.paymentMethod} | ${payment.paymentDate.toLocaleDateString()}`,
      leftCol + 70,
      doc.y - 9,
    );

    if (payment.transactionReference) {
      doc.text(`Reference:`, leftCol);
      doc.text(payment.transactionReference, leftCol + 70, doc.y - 9);
    }

    // ==========================
    // QR Verification Section (Downsized for A5)
    // ==========================
    doc.moveDown(1.5);
    const receiptNo = payment.receiptNumber ?? payment.id;
    const verificationUrl = `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/verify-receipt/${receiptNo}`;
    const qrBuffer = await QRCode.toBuffer(verificationUrl);

    const qrSize = 80; // Shrunk from 120
    const boxWidth = 160; // Shrunk from 220
    const boxX = (419.53 - boxWidth) / 2;

    doc.roundedRect(boxX, doc.y, boxWidth, 110, 5).lineWidth(0.5).stroke();
    const currentBoxY = doc.y;

    doc.fontSize(8).text('SCAN TO VERIFY', boxX, currentBoxY + 8, {
      width: boxWidth,
      align: 'center',
    });
    doc.image(qrBuffer, boxX + (boxWidth - qrSize) / 2, currentBoxY + 18, {
      width: qrSize,
    });
    doc.fontSize(7).text(receiptNo, boxX, currentBoxY + 100, {
      width: boxWidth,
      align: 'center',
    });

    // ==========================
    // Footer (Positioned at bottom)
    // ==========================
    doc.fontSize(8).font('Helvetica-Oblique');
    doc.text(
      'Thank you for your payment. This is a computer-generated receipt.',
      30,
      520,
      { align: 'center', width: 360 },
    );

    doc.fontSize(7).font('Helvetica').fillColor('#666666');
    const footerY = 540;
    doc.text(
      `Recorded By: ${payment.recordedBy?.email ?? 'System'}`,
      30,
      footerY,
      { align: 'center', width: 360 },
    );
    doc.text(`Generated on ${new Date().toLocaleString()}`, 30, footerY + 10, {
      align: 'center',
      width: 360,
    });

    doc.end();
  }

  async verifyReceipt(receiptNumber: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { receiptNumber },
      include: { member: true },
    });

    if (!payment) {
      return { valid: false };
    }

    // Properly construct the full name including otherNames if they exist
    const fullName = [
      payment.member.firstName,
      payment.member.otherNames,
      payment.member.lastName,
    ]
      .filter(Boolean) // Removes null/undefined/empty strings
      .join(' ');

    return {
      valid: true,
      receiptNumber: payment.receiptNumber,
      member: fullName,
      amount: payment.amount,
      paymentDate: payment.paymentDate,
      academicYear: payment.academicYear, // Year the payment was for
      paymentType: payment.paymentType, // e.g., "Dues" or "Shirt"
    };
  }
}
