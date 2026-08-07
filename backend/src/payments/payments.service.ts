import {
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentFilterDto } from './dto/payment-filter.dto';
import {
  BillType,
  FeeBearer,
  Prisma,
  PaymentStatus,
  UserRole,
} from '@prisma/client';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PermissionsService } from '../auth/permissions.service';
import { SettingsService } from '../settings/settings.service';
import { MembersService } from '../members/members.service';
import { DuesConfigService } from '../dues-config/dues-config.service';
import { Response, Request } from 'express';
import { Workbook } from 'exceljs';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import * as QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { AcademicYearsService } from 'src/academic-years/academic-years.service';

// PAYSTACK INTEGRATION
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
// import { HttpService } from '@nestjs/axios';
import { PaystackService } from './paystack.service';

//******* END OF PAYSTACK **********//

import { ActiveUserPayload } from '../common/types/active-user.type';
import {
  grossUpForMemberFees,
  splitMemberFeeCharge,
  weightedCommissionRate,
} from '../common/fees';
import {
  ExcelPaymentRow,
  ExcelReportRow,
  ExcelValueObject,
  PaymentSplit,
  PaystackTransactionData,
  PaystackWebhookEvent,
} from './payments.types';

// Member-side scope for a bill, as a Prisma where fragment: SELECTIVE bills
// reach only their assigned members, GLOBAL bills their level list (empty
// means every level). Returns {} for an unknown bill so the caller's other
// filters still apply.
function billScopeWhere(
  config: { id: string; type: BillType; levels: string[] } | null,
): Prisma.MemberWhereInput {
  if (!config) return {};
  if (config.type === BillType.SELECTIVE) {
    return { selectiveBills: { some: { billConfigurationId: config.id } } };
  }
  return config.levels.length > 0 ? { level: { in: config.levels } } : {};
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly settingsService: SettingsService,
    private readonly membersService: MembersService,
    private readonly duesConfigService: DuesConfigService,
    private readonly academicYearsService: AcademicYearsService,
    private readonly paystackService: PaystackService,
    private readonly permissions: PermissionsService,
  ) {}

  /**
   * True when a MEMBER-role caller may see payments that aren't their own —
   * i.e. they hold payments.view through a current executive position.
   * ADMIN/PATRON never reach this (their role checks pass first).
   */
  private async callerHasPaymentsView(user: AuthUser): Promise<boolean> {
    const access = await this.permissions.getEffectiveAccess(user);
    return access.permissions.includes('payments.view');
  }

  // --- PRIVATE HELPERS ---

  /**
   * SECURITY: appended to every generated receipt number. On its own the
   * `MM-NNNNNN-YYYY` counter is a small, walkable ID space — anyone can
   * sweep it against the public verify endpoint and read back every
   * member's name, amount, and payment date. This adds ~24 bits of
   * unguessable entropy per receipt so that sweep is no longer feasible,
   * without changing the number's format or breaking anything already
   * printed (older receipts issued before this change keep working;
   * they just don't get the extra suffix).
   */
  private randomReceiptSuffix(): string {
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  /**
   * Resolves the Member record linked to a User account. The FK for this
   * relation lives on User.memberId (Member.userId is a dead column that is
   * never written — do not use it for ownership checks).
   */
  private async getCallerMemberId(userId: string): Promise<string | null> {
    const caller = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { memberId: true },
    });
    return caller?.memberId ?? null;
  }

  /**
   * The numeric part of a receipt number used to come from
   * `tx.payment.count()` read at insert time — not atomic, so two
   * concurrent inserts could read the same count and mint the same
   * number, tripping the unique constraint on Payment.receiptNumber.
   * `payment_receipt_seq` (see the matching migration) is a real Postgres
   * sequence: nextval() is collision-free even across overlapping,
   * concurrent transactions.
   */
  private async nextReceiptSequenceNumber(
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const [{ nextval }] = await client.$queryRaw<{ nextval: bigint }[]>(
      Prisma.sql`SELECT nextval('payment_receipt_seq') AS nextval`,
    );
    return Number(nextval);
  }

  private async generateReceiptNumber(
    client: Prisma.TransactionClient = this.prisma,
    prefix = '',
  ): Promise<string> {
    const seq = await this.nextReceiptSequenceNumber(client);
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    return `${prefix}${month}-${String(seq).padStart(6, '0')}-${year}-${this.randomReceiptSuffix()}`;
  }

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
   * A SELECTIVE bill applies to nobody until an admin assigns it, so every
   * path that prices or reports a bill has to ask this before treating the
   * member as owing it. GLOBAL bills fall back to their `levels` scope (an
   * empty `levels` means every level).
   *
   * Without this, a SELECTIVE bill behaves exactly like a GLOBAL one — which
   * is what it did everywhere except findDebtors.
   */
  private async billAppliesToMember(
    bill: { id: string; type?: BillType | null; levels?: string[] | null },
    member: { id: string; level: string | null },
  ): Promise<boolean> {
    const levels = bill.levels ?? [];

    if (bill.type === BillType.SELECTIVE) {
      const assignment = await this.prisma.memberBill.findUnique({
        where: {
          memberId_billConfigurationId: {
            memberId: member.id,
            billConfigurationId: bill.id,
          },
        },
        select: { id: true },
      });
      return assignment !== null;
    }

    // A member without a recorded level can't be ruled out of any bill.
    return (
      levels.length === 0 || !member.level || levels.includes(member.level)
    );
  }

  /**
   * Dynamic price lookup from active Dues Configuration
   */
  private async getExpectedAmount(
    itemName: string,
    academicYear: string,
    tx: Prisma.TransactionClient,
    options?: { online?: boolean },
  ): Promise<number | null> {
    const config = await tx.billConfiguration.findFirst({
      where: {
        itemName: { equals: itemName.trim(), mode: 'insensitive' },
        year: { equals: academicYear.trim(), mode: 'insensitive' },
      },
      include: {
        paymentAccount: { select: { percentageCharge: true } },
        splitAccounts: {
          select: {
            sharePercent: true,
            paymentAccount: { select: { percentageCharge: true } },
          },
        },
      },
    });
    // A bill with a null amount has no configured price — treat it as "no
    // expected amount" rather than 0, which would otherwise mark every payment
    // (including a 0 charge) as FULL.
    if (!config || config.amount === null) return null;
    const principal = Number(config.amount);
    // Online charges against a member-bears-fees bill are grossed up
    // (commission + network fee), so "paid in full" means the grossed-up
    // total. Cash/manual payments carry no gateway fees and stay at the
    // configured amount. A member mixing channels on one bill lands between
    // the two totals — the fee share of every online part-payment is
    // proportional (see splitMemberFeeCharge), so that skew stays small.
    if (options?.online && config.feeBearer === FeeBearer.MEMBER) {
      const commissionRate = config.splitAccounts.length
        ? weightedCommissionRate(
            config.splitAccounts.map((s) => ({
              sharePercent: s.sharePercent,
              percentageCharge: s.paymentAccount.percentageCharge,
            })),
          )
        : (config.paymentAccount?.percentageCharge ?? 0) / 100;
      return grossUpForMemberFees(principal, commissionRate);
    }
    return principal;
  }

  /**
   * Centralized filtering logic for findAll and Export
   */
  private buildWhereClause(
    filters: PaymentFilterDto,
  ): Prisma.PaymentWhereInput {
    const where: { AND: Record<string, unknown>[] } = { AND: [] };

    const search = filters.search?.trim();
    const academicYear = filters.academicYear?.trim();
    const paymentType = filters.paymentType?.trim();
    const level = filters.level?.trim();
    const department = filters.department?.trim();
    const programme = filters.programme?.trim();

    // 1. Global Search (OR logic inside the AND)
    if (search) {
      where.AND.push({
        OR: [
          { receiptNumber: { contains: search, mode: 'insensitive' } },
          { transactionReference: { contains: search, mode: 'insensitive' } },
          { member: { firstName: { contains: search, mode: 'insensitive' } } },
          { member: { lastName: { contains: search, mode: 'insensitive' } } },
          {
            member: { indexNumber: { contains: search, mode: 'insensitive' } },
          },
          {
            member: {
              referenceNumber: { contains: search, mode: 'insensitive' },
            },
          },
        ],
      });
    }

    // 2. Direct Payment Filters
    // Case-insensitive/trimmed to match how these values are validated against
    // BillConfiguration at payment-creation time (see getExpectedAmount) — an
    // exact-match filter here would silently exclude otherwise-matching
    // payments whose stored casing/whitespace differs from the filter input.
    if (academicYear)
      where.AND.push({
        academicYear: { equals: academicYear, mode: 'insensitive' },
      });
    if (paymentType)
      where.AND.push({
        paymentType: { equals: paymentType, mode: 'insensitive' },
      });
    // 3. Status Filter (CRITICAL: Normalize to Uppercase for Enum)
    if (filters.paymentStatus) {
      const status = filters.paymentStatus.toUpperCase() as PaymentStatus;
      where.AND.push({ paymentStatus: status });
    }
    if (filters.paymentMethod)
      where.AND.push({ paymentMethod: filters.paymentMethod });

    // 3. Nested Member Filters (Merged into one object)
    if (level || department || programme) {
      // ✅ Tell TS this is exactly what Prisma expects for a Member filter
      const memberConditions: Prisma.MemberWhereInput = {};

      if (level) {
        memberConditions.level = level;
      }

      if (department) {
        // ✅ No more TS errors here! Prisma knows 'contains' and 'mode' are perfectly legal.
        memberConditions.department = {
          contains: department,
          mode: 'insensitive',
        };
      }

      if (programme) {
        memberConditions.programme = {
          contains: programme,
          mode: 'insensitive',
        };
      }

      where.AND.push({ member: memberConditions });
    }

    // 4. Date Range
    if (filters.startDate || filters.endDate) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (filters.startDate) {
        dateFilter.gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        dateFilter.lte = new Date(filters.endDate);
      }
      where.AND.push({ paymentDate: dateFilter });
    }
    return where.AND.length > 0 ? where : {};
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
          // Case-insensitive/trimmed: matches getExpectedAmount's lookup, so a
          // prior payment recorded with different casing/whitespace for the
          // same type/year still counts toward this total (an exact match
          // here would under-count and could wrongly leave someone PARTIAL).
          paymentType: { equals: dto.paymentType.trim(), mode: 'insensitive' },
          academicYear: {
            equals: dto.academicYear.trim(),
            mode: 'insensitive',
          },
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
      const receiptNumber = await this.generateReceiptNumber(tx);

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

    this.logger.log(
      `Payment recorded: ${payment.receiptNumber} (${payment.paymentType}, GHS ${Number(payment.amount).toFixed(2)}) for member ${member.indexNumber || member.referenceNumber}`,
    );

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
      .catch((e: unknown) =>
        this.logger.error(
          `Audit log failed for payment ${payment.id}`,
          e instanceof Error ? e.stack : String(e),
        ),
      );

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

  async getSummary(startDate?: string, endDate?: string) {
    const now = new Date();
    const currentYear = now.getFullYear();

    // 1. Calculate the "Academic Year" Range (Starting June 1st)
    // If current month is Jan-May (0-4), the academic year started June last year.
    // If current month is June-Dec (5-11), the academic year started June this year.
    const startYear = now.getMonth() >= 5 ? currentYear : currentYear - 1;

    const academicYearStart = new Date(startYear, 5, 1); // June 1st
    const academicYearEnd = new Date(startYear + 1, 4, 31, 23, 59, 59, 999); // May 31st

    // 1b. Build an optional date-range filter for the "Revenue Insights" date
    // filter (Range Start / Range End). Deliberately independent of the
    // academic-year window above, which must never be affected by this.
    let dateRangeWhere: Prisma.PaymentWhereInput = {};
    if (startDate || endDate) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (startDate) dateFilter.gte = new Date(startDate);
      if (endDate) dateFilter.lte = new Date(endDate);
      dateRangeWhere = { paymentDate: dateFilter };
    }

    // 2. Fetch all configured items from Dues Config to know what to aggregate
    const configs = await this.prisma.billConfiguration.findMany({
      select: { itemName: true },
      distinct: ['itemName'],
    });
    const configItemNames = configs.map((c) => c.itemName);

    // 3. Perform General Aggregates
    const [totalPayments, totalRev, currentAcademicYearRev] = await Promise.all(
      [
        this.prisma.payment.count({ where: dateRangeWhere }),
        this.prisma.payment.aggregate({
          where: dateRangeWhere,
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
      where: dateRangeWhere,
      _sum: { amount: true },
    });

    // 5. Format the breakdown into a clean object
    // We separate configured dues items from other types (like donations)
    const duesRevenue: Record<string, number> = {};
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
      (acc, cur) => acc + cur,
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
    // FIX 1: Override status before building the query to prevent Prisma contradictions
    if (exportType === 'full') filters.paymentStatus = 'FULL';
    if (exportType === 'partial') filters.paymentStatus = 'PARTIAL';

    const where = this.buildWhereClause(filters);

    // FIX 2: Safely extract member filters. `where.member` is undefined because
    // buildWhereClause nests member conditions inside the `AND` array.
    const memberWhere: Prisma.MemberWhereInput = {};
    if (filters.level) memberWhere.level = filters.level;
    if (filters.department)
      memberWhere.department = {
        contains: filters.department,
        mode: 'insensitive',
      };
    if (filters.programme)
      memberWhere.programme = {
        contains: filters.programme,
        mode: 'insensitive',
      };

    const workbook = new Workbook();
    const worksheet = workbook.addWorksheet('Payments Report');
    // Falling back to String(undefined) would protect the sheet with the
    // literal password "undefined" when FILE_PASSWORD is unset — use an empty
    // string (no protection) instead of a guessable one.
    const EXCEL_PASSWORD = process.env.FILE_PASSWORD || '';

    worksheet.columns = [
      { header: 'Receipt No', key: 'receipt', width: 15 },
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Member Name', key: 'name', width: 25 },
      { header: 'Index/Ref No.', key: 'identifier', width: 20 },
      { header: 'Academic Year', key: 'academicYear', width: 15 },
      { header: 'Payment Type', key: 'type', width: 20 },
      { header: 'Amount Paid (GH¢)', key: 'amount', width: 18 },
      { header: 'Debt/Amount Owing (GH¢)', key: 'status', width: 15 },
      { header: 'Method', key: 'method', width: 15 },
    ];
    worksheet.getRow(1).font = { bold: true };

    let reportData: ExcelReportRow[] = [];

    // Logic 1: Paid Records (all, full, partial)
    if (['all', 'full', 'partial'].includes(exportType)) {
      const payments = await this.prisma.payment.findMany({
        where,
        include: { member: true },
        orderBy: { paymentDate: 'desc' },
      });

      reportData = payments.map((p) => ({
        receipt: p.receiptNumber,
        date: p.paymentDate.toLocaleDateString(),
        name: `${p.member.firstName} ${p.member.otherNames ?? ''} ${p.member.lastName}`.replace(
          /\s+/g,
          ' ',
        ),
        identifier: p.member.indexNumber || p.member.referenceNumber,
        academicYear: p.academicYear,
        type: p.paymentType,
        amount: Number(p.amount).toFixed(2),
        status: p.paymentStatus,
        method: p.paymentMethod,
      }));
    }

    // Logic 2: Unpaid Records (none)
    else if (exportType === 'none') {
      const targetType = filters.paymentType;
      const targetYear =
        filters.academicYear?.trim() ||
        (await this.duesConfigService.getActive()).year;

      // --- FIX: Fetch the exact bill configuration to get the expected amount ---
      const targetConfig = await this.prisma.billConfiguration.findFirst({
        where: {
          itemName: { equals: targetType, mode: 'insensitive' },
          year: targetYear,
        },
      });

      // If a config is found, format its amount. Otherwise, fallback safely.
      const amountOwing = targetConfig
        ? Number(targetConfig.amount).toFixed(2)
        : 'UNPAID';

      const members = await this.prisma.member.findMany({
        where: {
          ...memberWhere, // Using the safely extracted member filters
          ...billScopeWhere(targetConfig),
          payments: {
            none: {
              paymentType: { equals: targetType, mode: 'insensitive' },
              academicYear: targetYear,
            },
          },
        },
      });

      reportData = members.map((m) => ({
        receipt: 'N/A',
        date: 'N/A',
        name: `${m.firstName} ${m.otherNames ?? ''} ${m.lastName}`.replace(
          /\s+/g,
          ' ',
        ),
        identifier: m.indexNumber || m.referenceNumber,
        academicYear: targetYear,
        type: targetType,
        amount: '0.00',
        status: amountOwing, // <--- Replaced 'UNPAID' with the actual expected amount
        method: 'N/A',
      }));
    }

    // Logic 3: Debtors (Partial Payers)
    // Logic 3: Debtors (Calculated Balances)
    else if (exportType === 'debtors') {
      const configsWhere: Prisma.BillConfigurationWhereInput = {};

      // FIX 1: Only enforce `isActive` if the user didn't specify a year.
      // If they ask for 2025/2026, we fetch it whether it's active, past, or future.
      if (filters.academicYear) {
        configsWhere.year = filters.academicYear;
      } else {
        configsWhere.isActive = true;
      }

      if (filters.paymentType) {
        configsWhere.itemName = {
          equals: filters.paymentType,
          mode: 'insensitive',
        };
      }

      const billingConfigs = await this.prisma.billConfiguration.findMany({
        where: configsWhere,
      });

      const members = await this.prisma.member.findMany({
        where: memberWhere,
        include: { payments: true },
      });

      // Who each bill actually applies to. SELECTIVE bills apply only to their
      // assigned members; GLOBAL bills to their level scope (empty = all).
      // Resolved up front so the member x bill loop below stays a pure filter
      // rather than issuing a query per pair.
      const assignedByConfig = new Map<string, Set<string>>();
      const selectiveConfigIds = billingConfigs
        .filter((c) => c.type === BillType.SELECTIVE)
        .map((c) => c.id);

      if (selectiveConfigIds.length) {
        const assignments = await this.prisma.memberBill.findMany({
          where: { billConfigurationId: { in: selectiveConfigIds } },
          select: { billConfigurationId: true, memberId: true },
        });
        for (const a of assignments) {
          const set = assignedByConfig.get(a.billConfigurationId) ?? new Set();
          set.add(a.memberId);
          assignedByConfig.set(a.billConfigurationId, set);
        }
      }

      const configApplies = (
        config: (typeof billingConfigs)[number],
        member: { id: string; level: string | null },
      ) => {
        if (config.type === BillType.SELECTIVE) {
          return assignedByConfig.get(config.id)?.has(member.id) ?? false;
        }
        return (
          config.levels.length === 0 ||
          !member.level ||
          config.levels.includes(member.level)
        );
      };

      members.forEach((m) => {
        billingConfigs.forEach((config) => {
          if (!configApplies(config, m)) return;

          const totalPaid = m.payments
            .filter(
              (p) =>
                // FIX 2: Added .trim() to ensure hidden spaces don't break the match
                p.paymentType.toLowerCase().trim() ===
                  config.itemName.toLowerCase().trim() &&
                p.academicYear.trim() === config.year.trim(),
            )
            .reduce((sum, p) => sum + Number(p.amount), 0);

          let isDebtor = false;

          if (filters.debtType === 'PARTIAL') {
            isDebtor = totalPaid > 0 && totalPaid < Number(config.amount);
          } else {
            isDebtor = totalPaid < Number(config.amount);
          }

          if (isDebtor) {
            reportData.push({
              receipt: 'N/A',
              date: 'N/A',
              name: `${m.firstName} ${m.otherNames ?? ''} ${m.lastName}`.replace(
                /\s+/g,
                ' ',
              ),
              identifier: m.indexNumber || m.referenceNumber,
              academicYear: config.year,
              type: config.itemName,
              amount: totalPaid.toFixed(2),
              status: `${(Number(config.amount) - totalPaid).toFixed(2)}`,
              method: 'N/A',
            });
          }
        });
      });
    }

    worksheet.addRows(reportData);

    // Apply protection
    await worksheet.protect(EXCEL_PASSWORD, {
      selectLockedCells: true,
      selectUnlockedCells: true,
      formatCells: false,
      formatColumns: false,
      formatRows: false,
      insertColumns: false,
      insertRows: false,
      insertHyperlinks: false,
      deleteColumns: false,
      deleteRows: false,
      sort: false,
      autoFilter: false,
      pivotTables: false,
    });

    const fileName = `Financial_Report_${exportType}_${new Date().toISOString().split('T')[0]}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename=${fileName}`);

    await workbook.xlsx.write(res);
    res.end();
  }

  async generateBulkUploadTemplate(res: Response) {
    const workbook = new Workbook();
    const worksheet = workbook.addWorksheet('Bulk Upload Template');

    worksheet.columns = [
      { header: 'Index/Ref Number', key: 'identifier', width: 20 },
      { header: 'Amount', key: 'amount', width: 15 },
      { header: 'Payment Type', key: 'type', width: 20 },
      { header: 'Payment Method', key: 'method', width: 18 },
      { header: 'Transaction Reference', key: 'reference', width: 22 },
      { header: '', key: 'unused', width: 12 },
      { header: 'Academic Year', key: 'academicYear', width: 15 },
    ];
    worksheet.getRow(1).font = { bold: true };

    worksheet.addRow({
      identifier: 'UA1234567',
      amount: 500,
      type: 'DUES',
      method: 'CASH',
      reference: '',
      unused: '',
      academicYear: '2024/2025',
    });

    const fileName = 'payment-bulk-upload-template.xlsx';

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

    await workbook.xlsx.write(res);
    res.end();
  }

  async processBulkUpload(
    fileBuffer: Buffer,
    activeUser: ActiveUserPayload,
    req: Request,
  ) {
    const workbook = new Workbook();
    // This monorepo has multiple @types/node versions installed, so exceljs's
    // Buffer type and this file's Buffer type are structurally incompatible at
    // the type level even though both are the same Node Buffer at runtime.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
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

    // Each row gets its own transaction rather than sharing one across the
    // whole batch. Postgres aborts an entire transaction after any statement
    // inside it fails, so sharing one meant a single bad row (e.g. a receipt
    // collision) poisoned every row after it — each failing with an unrelated
    // "current transaction is aborted" error, not its own actual problem.
    for (const data of rows) {
      try {
        await this.prisma.$transaction(async (tx) => {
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
            return;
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
            return;
          }

          let status: PaymentStatus = PaymentStatus.PARTIAL;
          const prev = await tx.payment.aggregate({
            where: {
              memberId: member.id,
              // See the equivalent case-insensitive/trimmed match in create()
              // above — keeps bulk-uploaded rows consistent with it.
              paymentType: { equals: data.type.trim(), mode: 'insensitive' },
              academicYear: {
                equals: data.academicYear.trim(),
                mode: 'insensitive',
              },
            },
            _sum: { amount: true },
          });

          const totalPaidSoFar = Number(prev._sum.amount || 0) + data.amount;
          if (totalPaidSoFar >= expected) {
            status = PaymentStatus.FULL;
          }

          const receipt = await this.generateReceiptNumber(tx);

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
        });
      } catch (err) {
        results.failed++;
        results.errors.push(
          `Row ${data.rowNumber}: ${err instanceof Error ? err.message : 'Unknown error'}`,
        );
      }
    }

    this.logger.log(
      `Bulk payment upload processed: ${results.successful} succeeded, ${results.failed} failed (of ${rows.length} rows)`,
    );
    if (results.failed > 0) {
      this.logger.warn(
        `Bulk payment upload had ${results.failed} failed row(s): ${results.errors.join('; ')}`,
      );
    }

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
      .catch((e: unknown) =>
        this.logger.error(
          'Audit log failed for bulk payment upload',
          e instanceof Error ? e.stack : String(e),
        ),
      );

    return results;
  }

  async generateReceipt(identifier: string, res: Response, user: AuthUser) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        OR: [
          { receiptNumber: identifier },
          {
            member: {
              OR: [
                { indexNumber: identifier },
                { referenceNumber: identifier },
              ],
            },
          },
        ],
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

    // MEMBER callers may only download receipts for their own payments —
    // admins, patrons, and executives holding payments.view can download
    // any member's.
    if (
      user.role === UserRole.MEMBER &&
      !(await this.callerHasPaymentsView(user))
    ) {
      const callerMemberId = await this.getCallerMemberId(user.id);
      if (!callerMemberId || payment.memberId !== callerMemberId) {
        throw new ForbiddenException(
          'You are not allowed to download this receipt.',
        );
      }
    }

    // Receipt letterhead comes from the same branding catalog the site uses,
    // so an association configures its identity once. getBranding() always
    // resolves (defaults fill any gap) — the previous per-key get() calls
    // threw NotFoundException, which would have failed receipt generation
    // outright on a database where a key had never been set.
    const branding = await this.settingsService.getBranding();

    let currentAcademicYear = 'N/A';
    try {
      const activeYearConfig = await this.academicYearsService.getActive();
      if (activeYearConfig) currentAcademicYear = activeYearConfig.name;
    } catch {
      currentAcademicYear =
        payment.academicYear || new Date().getFullYear().toString();
    }

    const orgName = branding['brand.fullName'] || branding['brand.name'] || '';
    const orgAddress = branding['brand.address'] ?? '';
    const orgPhone = branding['brand.phone'] ?? '';
    const orgEmail = branding['brand.email'] ?? '';
    const orgWebsite = branding['brand.siteUrl'] ?? '';

    const doc = new PDFDocument({
      size: 'A5',
      margin: 30,
      userPassword: '',
      ownerPassword: process.env.FILE_PASSWORD || 'OWNER_KEY_123',
      permissions: {
        modifying: false,
        copying: false,
        annotating: false,
        fillingForms: false,
        printing: 'highResolution',
      },
      pdfVersion: '1.4',
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename=receipt-${payment.receiptNumber ?? payment.id}.pdf`,
    );

    doc.pipe(res);

    // ==========================================
    // 1. VECTOR SECURITY MESH (Flattening Camouflage)
    // ==========================================
    doc.save();
    doc.lineWidth(0.1).opacity(0.04).strokeColor('#000000');
    // Draw slanted paths to break up text-line detection
    for (let i = 0; i < 420; i += 10) {
      doc
        .moveTo(i, 0)
        .lineTo(i + 30, 600)
        .stroke();
    }
    // Draw horizontal wave paths
    for (let j = 0; j < 600; j += 20) {
      doc
        .moveTo(0, j)
        .bezierCurveTo(140, j - 15, 280, j + 15, 420, j)
        .stroke();
    }
    doc.restore();

    // ==========================
    // 2. Watermark
    // ==========================
    doc.save();
    doc.rotate(-45, { origin: [210, 297] });
    doc.fillColor('#F2F2F2');
    doc.fontSize(40);
    doc.text(orgName, 0, 280, { align: 'center', width: 420 });
    doc.restore();
    doc.fillColor('black');

    // ==========================
    // 3. Logo & Header
    // ==========================
    const logoPath = path.join(process.cwd(), 'assets', 'logo.jpg');
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, 30, 30, { width: 50 });
    }

    doc.fontSize(14).font('Helvetica-Bold');
    doc.text(orgName, 90, 32);
    doc.fontSize(8).font('Helvetica');
    doc.text(orgAddress, 90, 50);
    // Only render the contact line for details this association actually
    // filled in — an unconfigured one would otherwise print "Phone:  | Email: ".
    const contactLine = [
      orgPhone && `Phone: ${orgPhone}`,
      orgEmail && `Email: ${orgEmail}`,
    ]
      .filter(Boolean)
      .join(' | ');
    doc.text(contactLine, 90, 60);
    doc.text(orgWebsite, 90, 70);

    doc.moveTo(30, 90).lineTo(390, 90).stroke('black');

    doc.moveDown(3);
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('OFFICIAL PAYMENT RECEIPT', { align: 'center' });
    doc.moveDown(1);

    // ==========================================
    // 4. Information Fields with Invisible Masks
    // ==========================================
    // Helper to draw text and immediately cover it with an invisible vector mask
    const drawHardenedField = (
      label: string,
      value: string,
      x: number,
      y: number,
      isAmount = false,
    ) => {
      const valueX = x + 75;

      // Draw Label
      doc.fontSize(9).font('Helvetica').fillColor('#666666').text(label, x, y);

      // Draw Value
      doc
        .fontSize(isAmount ? 11 : 9)
        .font('Helvetica-Bold')
        .fillColor('#000000')
        .text(value, valueX, isAmount ? y - 1 : y);

      // THE MASK: An invisible rectangle over the value to block selection/editing
      // This is the core of "Vector Flattening" in PDFKit
      doc
        .rect(valueX - 2, y - 2, 280, isAmount ? 14 : 11)
        .fillOpacity(0)
        .fill('#FFFFFF')
        .fillOpacity(1);
      doc.fillColor('black'); // Reset
    };

    let rowY = doc.y;

    drawHardenedField(
      `Receipt No:`,
      payment.receiptNumber ?? payment.id,
      35,
      rowY,
    );
    rowY += 15;
    drawHardenedField(`Academic Year:`, currentAcademicYear, 35, rowY);
    rowY += 15;

    const fullName =
      `${payment.member.firstName} ${payment.member.otherNames ?? ''} ${payment.member.lastName}`.toUpperCase();
    drawHardenedField(`Payer Name:`, fullName, 35, rowY);
    rowY += 15;

    const idNum =
      payment.member.indexNumber || payment.member.referenceNumber || 'N/A';
    drawHardenedField(`Index Number:`, idNum, 35, rowY);
    rowY += 15;

    const progInfo = `${payment.member.programme ?? 'N/A'} (Level ${payment.member.level ?? ''})`;
    drawHardenedField(`Programme:`, progInfo, 35, rowY);

    rowY += 18;
    doc.rect(30, rowY, 360, 0.5).fill('#EEEEEE');
    rowY += 15;

    drawHardenedField(
      `Payment For:`,
      `${payment.paymentType} (${payment.academicYear})`,
      35,
      rowY,
    );
    rowY += 20;

    drawHardenedField(
      `Amount:`,
      `GHS ${Number(payment.amount).toFixed(2)}`,
      35,
      rowY,
      true,
    );
    rowY += 18;

    const methodDate = `${payment.paymentMethod} | ${payment.paymentDate.toLocaleDateString()}`;
    drawHardenedField(`Method/Date:`, methodDate, 35, rowY);
    rowY += 15;

    drawHardenedField(`Status:`, `${payment.paymentStatus} PAYMENT`, 35, rowY);

    if (payment.transactionReference) {
      rowY += 15;
      drawHardenedField(`Reference:`, payment.transactionReference, 35, rowY);
    }

    // ==========================
    // 5. QR Verification Section
    // ==========================
    doc.moveDown(2);
    const receiptNo = payment.receiptNumber ?? payment.id;
    // FRONTEND_URL must be set in production — without it the QR encodes a
    // literal "undefined/..." URL. The frontend's verification page lives at
    // /verify/[receiptNo] (frontend/app/verify/[receiptNo]/page.tsx).
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const verificationUrl = `${frontendUrl}/verify/${receiptNo}`;
    const qrBuffer = await QRCode.toBuffer(verificationUrl);

    const qrSize = 80;
    const boxWidth = 160;
    const boxX = (419.53 - boxWidth) / 2;

    // Position the box below the last text row
    const qrBoxY = rowY + 25;
    doc
      .roundedRect(boxX, qrBoxY, boxWidth, 110, 5)
      .lineWidth(0.5)
      .stroke('#CCCCCC');

    doc
      .fontSize(8)
      .font('Helvetica')
      .text('SCAN TO VERIFY', boxX, qrBoxY + 8, {
        width: boxWidth,
        align: 'center',
      });
    doc.image(qrBuffer, boxX + (boxWidth - qrSize) / 2, qrBoxY + 18, {
      width: qrSize,
    });
    doc.fontSize(7).text(receiptNo, boxX, qrBoxY + 100, {
      width: boxWidth,
      align: 'center',
    });

    // ==========================
    // 6. Footer
    // ==========================
    doc.fontSize(8).font('Helvetica-Oblique').fillColor('#777777');
    doc.text(
      'Thank you for your payment. This is a computer-generated, vector-protected receipt.',
      30,
      520,
      { align: 'center', width: 360 },
    );

    doc.fontSize(7).font('Helvetica').fillColor('#999999');
    const footerY = 540;
    doc.text(
      `Recorded By: ${payment.recordedBy?.userName ?? 'System'} (${payment.recordedBy?.email})`,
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
    const identifier =
      payment.member.indexNumber || payment.member.referenceNumber;

    return {
      valid: true,
      receiptNumber: payment.receiptNumber,
      member: fullName,
      amount: payment.amount,
      paymentDate: payment.paymentDate,
      academicYear: payment.academicYear, // Year the payment was for
      paymentType: payment.paymentType, // e.g., "Dues" or "Shirt"
      identifier: identifier,
    };
  }

  // Public member/bill verification behind the /verify page's search mode.
  // Reveals only the member's name, which bills apply to them, and whether a
  // selected bill is settled — the name is already public via
  // GET /members/:identifier, and settlement status via the initialize
  // endpoint's settled-bill rejection.
  //
  // Without paymentType/academicYear it resolves the member and lists the
  // active bills applicable to them (BillConfiguration.levels vs
  // Member.level); with both, it reports that bill's settlement status.
  async verifyMemberPayment(
    identifier: string,
    paymentType?: string,
    academicYear?: string,
  ) {
    const cleanId = identifier.trim();
    const member = await this.prisma.member.findFirst({
      where: {
        OR: [{ indexNumber: cleanId }, { referenceNumber: cleanId }],
      },
    });

    if (!member) {
      return { found: false as const };
    }

    const fullName = [member.firstName, member.otherNames, member.lastName]
      .filter(Boolean)
      .join(' ');

    if (!paymentType || !academicYear) {
      const [activeBills, memberPayments] = await Promise.all([
        this.prisma.billConfiguration.findMany({
          where: { isActive: true },
          orderBy: [{ year: 'desc' }, { itemName: 'asc' }],
          select: {
            id: true,
            itemName: true,
            year: true,
            amount: true,
            levels: true,
            type: true,
          },
        }),
        this.prisma.payment.findMany({
          where: { memberId: member.id },
          select: { paymentType: true, academicYear: true, amount: true },
        }),
      ]);
      const applicability = await Promise.all(
        activeBills.map((bill) => this.billAppliesToMember(bill, member)),
      );
      const applicable = activeBills.filter((_, i) => applicability[i]);

      // Trimmed + case-insensitive like everywhere payments meet bills.
      const paidToward = (itemName: string, year: string) =>
        memberPayments
          .filter(
            (p) =>
              p.paymentType.trim().toLowerCase() ===
                itemName.trim().toLowerCase() &&
              p.academicYear.trim().toLowerCase() === year.trim().toLowerCase(),
          )
          .reduce((sum, p) => sum + Number(p.amount), 0);

      return {
        found: true as const,
        member: fullName,
        identifier: member.indexNumber || member.referenceNumber,
        bills: applicable.map(({ levels: _levels, type: _type, ...bill }) => {
          const amount = bill.amount === null ? null : Number(bill.amount);
          const totalPaid = paidToward(bill.itemName, bill.year);
          const status: 'FULL' | 'PARTIAL' | 'NONE' =
            totalPaid <= 0
              ? 'NONE'
              : amount !== null && totalPaid >= amount
                ? 'FULL'
                : 'PARTIAL';
          return { ...bill, amount, totalPaid, status };
        }),
      };
    }

    // Trimmed + case-insensitive on both fields, matching how payments are
    // validated against BillConfiguration at record time (getExpectedAmount).
    const matchedBill = await this.prisma.billConfiguration.findFirst({
      where: {
        itemName: { equals: paymentType.trim(), mode: 'insensitive' },
        year: { equals: academicYear.trim(), mode: 'insensitive' },
      },
    });

    // This endpoint is public, so a bill the member was never assigned must
    // not be quoted back as something they owe. Payments already recorded
    // against it still show — only the bill's price is withheld.
    const bill =
      matchedBill && (await this.billAppliesToMember(matchedBill, member))
        ? matchedBill
        : null;

    const payments = await this.prisma.payment.findMany({
      where: {
        memberId: member.id,
        paymentType: { equals: paymentType.trim(), mode: 'insensitive' },
        academicYear: { equals: academicYear.trim(), mode: 'insensitive' },
      },
      orderBy: { paymentDate: 'desc' },
      select: {
        receiptNumber: true,
        amount: true,
        paymentDate: true,
        paymentMethod: true,
      },
    });

    const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const billAmount =
      bill && bill.amount !== null ? Number(bill.amount) : null;
    const status: 'FULL' | 'PARTIAL' | 'NONE' =
      payments.length === 0
        ? 'NONE'
        : billAmount !== null && totalPaid >= billAmount
          ? 'FULL'
          : 'PARTIAL';

    return {
      found: true as const,
      member: fullName,
      identifier: member.indexNumber || member.referenceNumber,
      paymentType: bill?.itemName ?? paymentType.trim(),
      academicYear: bill?.year ?? academicYear.trim(),
      billAmount,
      totalPaid,
      status,
      payments,
    };
  }

  async findDebtors(filters: {
    academicYear: string;
    paymentType: string;
    debtType?: 'NONE' | 'PARTIAL' | 'ALL';
    search?: string;
    level?: string;
    department?: string;
    programme?: string;
    page?: string | number;
    limit?: string | number;
  }) {
    const {
      academicYear,
      paymentType,
      debtType = 'ALL',
      search,
      level,
      department,
      programme,
    } = filters;

    if (typeof academicYear !== 'string' || !academicYear.trim()) {
      throw new BadRequestException('academicYear is required');
    }
    if (typeof paymentType !== 'string' || !paymentType.trim()) {
      throw new BadRequestException('paymentType is required');
    }

    // Clamped, not just defaulted: a negative page would otherwise reach
    // Array.slice as a negative index and silently return a window counted
    // from the end of the result set.
    const page = Math.max(1, Math.trunc(Number(filters.page)) || 1);
    const limit = Math.min(
      200,
      Math.max(1, Math.trunc(Number(filters.limit)) || 50),
    );
    const skip = (page - 1) * limit;

    const config = await this.prisma.billConfiguration.findFirst({
      where: {
        year: academicYear.trim(),
        itemName: { equals: paymentType.trim(), mode: 'insensitive' },
      },
    });

    if (!config) {
      return { data: [], meta: { total: 0, page, limit, totalPages: 1 } };
    }

    const memberWhere: Prisma.MemberWhereInput = {};

    if (department)
      memberWhere.department = { contains: department, mode: 'insensitive' };
    if (programme)
      memberWhere.programme = { contains: programme, mode: 'insensitive' };
    if (search) {
      memberWhere.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { indexNumber: { contains: search, mode: 'insensitive' } },
        { referenceNumber: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Type definition for a member that includes their payments
    type MemberWithPayments = Prisma.MemberGetPayload<{
      include: { payments: true };
    }>;

    const expectedAmount = Number(config.amount);

    // Strictly typed helper function to process members into debtors
    const processDebtor = (m: MemberWithPayments) => {
      const paid = m.payments.reduce((sum, p) => sum + Number(p.amount), 0);
      const balance = expectedAmount - paid;
      const status = paid === 0 ? 'NONE' : 'PARTIAL';

      return {
        id: `${m.id}-${config.id}`,
        academicYear: config.year,
        itemName: config.itemName,
        totalAmount: expectedAmount.toString(),
        amountPaid: paid.toString(),
        balance: balance.toString(),
        status,
        member: {
          id: m.id,
          firstName: m.firstName,
          lastName: m.lastName,
          otherNames: m.otherNames,
          indexNumber: m.indexNumber,
          referenceNumber: m.referenceNumber,
          level: m.level,
          programme: m.programme,
          department: m.department,
        },
      };
    };

    // We use a generic array to hold the processed results,
    // avoiding the complex Prisma nested relation type clashes
    let rawResults: ReturnType<typeof processDebtor>[] = [];

    if (config.type === 'SELECTIVE') {
      if (level) memberWhere.level = level;

      const assignments = await this.prisma.memberBill.findMany({
        where: {
          billConfigurationId: config.id,
          member: memberWhere,
        },
        include: {
          member: {
            include: {
              payments: {
                where: {
                  paymentType: { equals: paymentType, mode: 'insensitive' },
                  academicYear,
                },
              },
            },
          },
        },
      });

      // Map immediately to the final structure
      rawResults = assignments.map((a) => processDebtor(a.member));
    } else {
      if (level) {
        memberWhere.level = level;
      } else if (
        config.isActive &&
        config.levels &&
        Array.isArray(config.levels) &&
        config.levels.length > 0
      ) {
        memberWhere.level = { in: config.levels };
      }

      const members = await this.prisma.member.findMany({
        where: memberWhere,
        include: {
          payments: {
            where: {
              paymentType: { equals: paymentType, mode: 'insensitive' },
              academicYear,
            },
          },
        },
      });

      // Map immediately to the final structure
      rawResults = members.map((m) => processDebtor(m));
    }

    // Filter by Debt Status
    const results = rawResults.filter((d) => {
      if (Number(d.balance) <= 0) return false;
      if (debtType === 'NONE' && d.status !== 'NONE') return false;
      if (debtType === 'PARTIAL' && d.status !== 'PARTIAL') return false;
      return true;
    });

    const total = results.length;
    const paginatedData = results.slice(skip, skip + limit);

    return {
      data: paginatedData,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findMemberHistoryByIdentifier(identifier: string, user: AuthUser) {
    // 1. Find the member using either Index Number or Reference Number
    const member = await this.prisma.member.findFirst({
      where: {
        OR: [{ indexNumber: identifier }, { referenceNumber: identifier }],
      },
    });

    if (!member) {
      throw new NotFoundException(
        `Member with identifier ${identifier} not found.`,
      );
    }

    // MEMBER callers may only view their own payment history — admins,
    // patrons, and executives holding payments.view can view any member's.
    // (Ownership is resolved via User.memberId — Member.userId is never
    // written, so comparing against it denied members their own history.)
    if (
      user.role === UserRole.MEMBER &&
      !(await this.callerHasPaymentsView(user))
    ) {
      const callerMemberId = await this.getCallerMemberId(user.id);
      if (!callerMemberId || member.id !== callerMemberId) {
        throw new ForbiddenException(
          'You are not allowed to view this payment history.',
        );
      }
    }

    // 2. Fetch payments for this specific member ID
    return await this.prisma.payment.findMany({
      where: { memberId: member.id },
      orderBy: { paymentDate: 'desc' },
    });
  }

  // ---------------------------------------------------------
  // 1. INITIALIZE: Call this from your frontend "Pay" button
  async initializePayment(dto: CreatePaymentDto, user?: ActiveUserPayload) {
    // 1. Fetch the member securely from the database
    const member = await this.membersService.findOne(dto.memberIdentifier);

    // 2. Safely extract an email.
    const email = member.email || 'finance@yourschool.com';

    // Route the charge to the bill's collection account when one is set.
    // paymentType carries the bill's itemName (see /pay and the member
    // portal), so look the bill up by (year, itemName); bills without an
    // account settle into the main Paystack balance as before.
    // Trimmed + case-insensitive on BOTH fields to match getExpectedAmount:
    // if this lookup missed where that one hit (e.g. a trailing space in
    // academicYear), the amount cap below would be skipped while the payment
    // still attached to the bill at record time — the cap would fail open.
    const billConfig = await this.prisma.billConfiguration.findFirst({
      where: {
        year: { equals: dto.academicYear.trim(), mode: 'insensitive' },
        itemName: { equals: dto.paymentType.trim(), mode: 'insensitive' },
      },
      include: {
        paymentAccount: true,
        splitAccounts: {
          select: {
            sharePercent: true,
            paymentAccount: {
              select: { subaccountCode: true, percentageCharge: true },
            },
          },
          orderBy: { sharePercent: 'desc' },
        },
      },
    });
    // A SELECTIVE bill is only payable by the members an admin assigned it to.
    // This endpoint is public, so without the check anyone could start a
    // checkout against a bill that was never theirs — and the payment would
    // then be graded against it at record time.
    if (billConfig && !(await this.billAppliesToMember(billConfig, member))) {
      throw new BadRequestException(
        `"${billConfig.itemName}" is not billed to this member.`,
      );
    }

    const collectionAccount =
      billConfig?.paymentAccount && billConfig.paymentAccount.isActive
        ? billConfig.paymentAccount
        : null;

    // SECURITY: the amount is client-supplied and this endpoint is public, so
    // cap it server-side against the bill's outstanding balance. Without this
    // a payer could charge a token amount and — via the FULL/PARTIAL status
    // now derived at record time — still be recorded against the bill.
    // Clamp rather than reject: the anonymous /pay page can't know the
    // payer's balance (payment history is auth-only by design) and pre-fills
    // the full bill amount, so a hard error would strand anyone who had
    // already part-paid. Paystack's checkout shows the payer the final
    // amount before they authorize it. No balance figures in error messages
    // either — this endpoint must not disclose a member's balance to
    // anonymous callers. Skipped when there's no priced bill (e.g.
    // donations), which are legitimately open-ended.
    let chargeAmount = Number(dto.amount);
    // Member-bears-fees bills: flat integration share for this charge, in
    // pesewas, passed to Paystack as transaction_charge so the subaccount
    // nets the bill's principal (see common/fees.ts).
    let transactionChargePesewas: number | undefined;
    // Multi-account bills: Paystack dynamic flat split for this charge.
    let dynamicSplit: Record<string, unknown> | undefined;
    const splitEntries = billConfig?.splitAccounts ?? [];
    if (billConfig && billConfig.amount !== null) {
      const principal = Number(billConfig.amount);
      const memberBearsFees = billConfig.feeBearer === FeeBearer.MEMBER;
      // Effective commission rate: share-weighted across a split's accounts,
      // or the single collection account's own rate.
      const commissionRate = splitEntries.length
        ? weightedCommissionRate(
            splitEntries.map((s) => ({
              sharePercent: s.sharePercent,
              percentageCharge: s.paymentAccount.percentageCharge,
            })),
          )
        : (billConfig.paymentAccount?.percentageCharge ?? 0) / 100;
      // The payer-facing bill total: grossed up when the member bears fees.
      // Must mirror dues-config's withPayable so the cap matches the price
      // the /pay page displayed.
      const expected = memberBearsFees
        ? grossUpForMemberFees(principal, commissionRate)
        : principal;
      const prior = await this.prisma.payment.aggregate({
        where: {
          memberId: member.id,
          paymentType: { equals: dto.paymentType.trim(), mode: 'insensitive' },
          academicYear: {
            equals: dto.academicYear.trim(),
            mode: 'insensitive',
          },
        },
        _sum: { amount: true },
      });
      const outstanding =
        Math.round((expected - Number(prior._sum.amount || 0)) * 100) / 100;
      if (outstanding <= 0) {
        throw new BadRequestException(
          `This bill (${billConfig.itemName}, ${billConfig.year}) has already been settled.`,
        );
      }
      chargeAmount = Math.min(chargeAmount, outstanding);

      if (splitEntries.length >= 2) {
        // Flat dynamic split: each account receives its exact pesewa slice
        // of this charge; the unallocated remainder stays with the main
        // integration, which also bears Paystack's fee (bearer_type
        // 'account') — commission and rounding both land there.
        // The association's part of this charge (principal-proportional for
        // member-bears-fees; the whole charge otherwise):
        const principalPortion = memberBearsFees
          ? (chargeAmount * principal) / expected
          : chargeAmount;
        dynamicSplit = {
          type: 'flat',
          bearer_type: 'account',
          subaccounts: splitEntries.map((s) => ({
            subaccount: s.paymentAccount.subaccountCode,
            share: Math.round(
              principalPortion *
                (s.sharePercent / 100) *
                // Association-bears-fees keeps each account's own commission
                // economics: the platform retains percentageCharge% of the
                // slice, exactly like a single-account percentage split.
                (memberBearsFees
                  ? 1
                  : 1 - s.paymentAccount.percentageCharge / 100) *
                100,
            ),
          })),
        };
      } else if (memberBearsFees && collectionAccount) {
        const { platformCharge } = splitMemberFeeCharge(
          chargeAmount,
          principal,
          expected,
        );
        if (platformCharge > 0) {
          transactionChargePesewas = Math.round(platformCharge * 100);
        }
      }
    }

    // 3. Await the Paystack response so we can log the generated reference
    const paystackResponse = await this.paystackService.initialize(
      email,
      chargeAmount,
      {
        memberIdentifier: dto.memberIdentifier,
        paymentType: dto.paymentType,
        academicYear: dto.academicYear,
        purpose: dto.purpose,
        userId: user?.id || 'UNKNOWN',
      },
      dynamicSplit
        ? { split: dynamicSplit }
        : collectionAccount
          ? {
              subaccount: collectionAccount.subaccountCode,
              transactionChargePesewas,
            }
          : undefined,
    );

    // 4. CREATE THE AUDIT LOG
    try {
      // Paystack returns the generated reference inside the data object
      const paymentReference = paystackResponse?.reference || 'UNKNOWN_REF';

      await this.auditLogs.createLog(
        'PAYMENT_INITIALIZED', // Action
        'PAYMENT', // Entity
        user, // The user who clicked the pay button (if logged in)
        paymentReference, // Entity ID: Use Paystack's transaction reference
        `Initiated checkout of ${chargeAmount} GHS for ${dto.memberIdentifier} (${dto.purpose})`,
        { before: dto, after: paystackResponse }, // Snapshots: Store what they asked for vs what Paystack returned
        undefined, // Express request object (unavailable here)
        undefined, // Prisma transaction client
        {
          // Fallback Member details (if user is not logged in)
          id: member.id,
          email: member.email,
          firstName: member.firstName,
          lastName: member.lastName,
        },
      );
    } catch (auditError) {
      // Catch errors silently so the student still gets their checkout link even if logging fails
      this.logger.error(
        `Failed to create audit log for payment initialization (${dto.memberIdentifier})`,
        auditError instanceof Error ? auditError.stack : String(auditError),
      );
    }

    this.logger.log(
      `Paystack checkout initialized for ${dto.memberIdentifier}: GHS ${chargeAmount} (${dto.paymentType}/${dto.academicYear})`,
    );

    // 5. Return the link to the frontend
    return paystackResponse;
  }

  // Ensure your webhook method matches the name the controller is calling
  async handleWebhook(
    body: PaystackWebhookEvent,
    signature: string,
    rawBody: Buffer,
  ) {
    if (!this.paystackService.verifySignature(signature, rawBody)) {
      this.logger.warn('Rejected Paystack webhook: invalid signature');
      throw new UnauthorizedException('Invalid Paystack Signature');
    }

    this.logger.log(`Received Paystack webhook event: ${body.event}`);

    if (body.event === 'charge.success') {
      return await this.recordVerifiedPayment(body.data);
    }
  }

  /**
   * Browser-callback fallback for webhook delivery failures: Paystack's
   * onSuccess hands the frontend a reference, and this re-verifies it
   * against Paystack's API before recording. Never trusts the caller —
   * amount, status, and metadata all come from the verify response, and
   * recordVerifiedPayment is idempotent, so racing the webhook is safe.
   */
  async confirmTransaction(reference: string) {
    const transaction = await this.paystackService.verifyTransaction(reference);

    if (transaction.status !== 'success') {
      this.logger.warn(
        `Refused to record Paystack ref ${reference}: status=${transaction.status}`,
      );
      throw new BadRequestException(
        `Transaction has not completed successfully (status: ${transaction.status ?? 'unknown'}).`,
      );
    }

    const payment = await this.recordVerifiedPayment(transaction);

    return {
      verified: true,
      reference,
      receiptNumber: payment.receiptNumber,
      amount: Number(payment.amount),
    };
  }

  /**
   * Idempotent on the Paystack reference: the charge.success webhook, its
   * retries, and the browser-callback confirmation all funnel through here,
   * and any of them may race the others. First writer wins; everyone else
   * gets the already-recorded payment back.
   */
  async recordVerifiedPayment(data: PaystackTransactionData) {
    this.logger.log(
      `Processing verified Paystack payment: ref=${data.reference}, amount=${data.amount / 100}, channel=${data.channel}`,
    );
    const rawAmount = data.amount / 100;
    const transactionId = data.reference;
    const customerEmail = data.customer?.email;
    const paymentChannel = data.channel;
    // const paymentMethod = data.authorization?.bank;
    const { memberIdentifier, paymentType, academicYear, purpose } =
      data.metadata;

    // Cheap early exit for the common case (webhook already landed).
    const alreadyRecorded = await this.prisma.payment.findUnique({
      where: { transactionId },
    });
    if (alreadyRecorded) {
      this.logger.log(
        `Paystack ref ${transactionId} already recorded as ${alreadyRecorded.receiptNumber}; skipping duplicate.`,
      );
      return alreadyRecorded;
    }

    if (!memberIdentifier) {
      throw new Error(
        'Strict Audit Failed: No memberIdentifier found in metadata.',
      );
    }

    // 1. Fetch Member Profile
    const memberProfile = await this.prisma.member.findFirst({
      where: {
        OR: [
          { indexNumber: memberIdentifier },
          { referenceNumber: memberIdentifier },
        ],
      },
      include: { user: true },
    });

    if (!memberProfile) {
      throw new Error(
        `Strict Audit Failed: Could not find a Member profile for ${memberIdentifier}.`,
      );
    }

    // 2. Determine Real User ID (Priority Order)
    // Priority A: The User account directly linked to the Member profile
    // Priority B: A User account that matches the email provided by Paystack
    // Priority C: Admin Fallback

    let realUserId: string | null = memberProfile.user?.id || null;

    if (!realUserId && customerEmail) {
      const userByEmail = await this.prisma.user.findUnique({
        where: { email: customerEmail },
        select: { id: true },
      });
      if (userByEmail) {
        realUserId = userByEmail.id;
        this.logger.log(
          `Matched Paystack payment to User account via email: ${customerEmail}`,
        );
      }
    }

    // Admin Fallback
    if (!realUserId) {
      const fallbackAdmin = await this.prisma.user.findFirst({
        where: { role: 'ADMIN' },
        select: { id: true },
      });

      if (!fallbackAdmin) {
        throw new Error(
          `Strict Audit Failed: No Admin found to record public payment for ${memberIdentifier}.`,
        );
      }
      realUserId = fallbackAdmin.id;
      this.logger.warn(
        `No user match for Paystack payment (${memberIdentifier}); recording under fallback Admin ID: ${realUserId}`,
      );
    }

    // 3. Generate Receipt Number
    const receiptNumber = await this.generateReceiptNumber(this.prisma, 'ONL-');

    // Attribute the charge to the subaccount it actually settled into,
    // straight from Paystack's payload. No bill-config fallback on purpose:
    // a charge without a subaccount object wasn't split, and the bill's
    // current account may not be the one that was live at charge time.
    const subaccountCode = data.subaccount?.subaccount_code;
    let paymentAccountId: string | null = null;
    if (subaccountCode) {
      const paymentAccount = await this.prisma.paymentAccount.findUnique({
        where: { subaccountCode },
        select: { id: true },
      });
      paymentAccountId = paymentAccount?.id ?? null;
      if (!paymentAccount) {
        this.logger.warn(
          `Paystack ref ${transactionId} settled into unknown subaccount ${subaccountCode}; recording without an account link.`,
        );
      }
    }
    const split = this.computeSplit(data);

    // Multi-account (dynamic split) charges carry a `split` object instead
    // of `subaccount`. Its shape varies by API surface, so store it raw for
    // attribution/debugging rather than parsing it into PaymentSplit.
    const paystackSplit =
      data.split &&
      typeof data.split === 'object' &&
      Object.keys(data.split).length > 0
        ? data.split
        : null;
    if (paystackSplit && !subaccountCode) {
      this.logger.log(
        `Paystack ref ${transactionId} settled through a multi-account split; raw split details kept in metadata.`,
      );
    }
    const paymentMetadata =
      split || paystackSplit
        ? ({
            ...(split ? { split } : {}),
            ...(paystackSplit ? { paystackSplit } : {}),
          } as unknown as Prisma.InputJsonValue)
        : undefined;

    // Derive FULL vs PARTIAL the same way the manual create() path does:
    // sum what this member has already paid toward this bill (type + year),
    // add this charge, and compare to the bill's configured amount. Without
    // this the schema default (FULL) was applied to every online payment, so
    // an underpayment showed as fully paid. When there's no priced bill for
    // the type/year (e.g. donations), leave it at FULL — there's nothing to
    // be short of.
    let paymentStatus: PaymentStatus = PaymentStatus.FULL;
    if (paymentType && academicYear) {
      const expected = await this.getExpectedAmount(
        paymentType,
        academicYear,
        this.prisma,
        // Online charge: a member-bears-fees bill is only settled once the
        // grossed-up total is in, not the bare principal.
        { online: true },
      );
      if (expected !== null) {
        const prior = await this.prisma.payment.aggregate({
          where: {
            memberId: memberProfile.id,
            paymentType: { equals: paymentType.trim(), mode: 'insensitive' },
            academicYear: { equals: academicYear.trim(), mode: 'insensitive' },
          },
          _sum: { amount: true },
        });
        const totalAfter = Number(prior._sum.amount || 0) + rawAmount;
        paymentStatus =
          totalAfter >= expected ? PaymentStatus.FULL : PaymentStatus.PARTIAL;
      }
    }

    // 4. Create Payment. The unique index on transactionId is the real
    // race guard: if the webhook and the callback confirmation both pass
    // the findUnique check above, the loser's insert throws P2002 and we
    // return the winner's row instead.
    let newPayment: Awaited<ReturnType<typeof this.prisma.payment.create>>;
    try {
      newPayment = await this.prisma.payment.create({
        data: {
          amount: rawAmount,
          paymentType: paymentType,
          academicYear: academicYear,
          paymentStatus,
          purpose: purpose,
          paymentMethod: 'ONLINE',
          paymentChannel: paymentChannel,
          transactionId: transactionId,
          receiptNumber: receiptNumber,
          notes: 'Automated portal payment via Paystack',
          member: {
            connect: { id: memberProfile.id },
          },
          recordedBy: {
            connect: { id: realUserId },
          },
          ...(paymentAccountId
            ? { paymentAccount: { connect: { id: paymentAccountId } } }
            : {}),
          ...(paymentMetadata ? { metadata: paymentMetadata } : {}),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        (error.meta?.target as string[] | undefined)?.includes('transactionId')
      ) {
        const winner = await this.prisma.payment.findUnique({
          where: { transactionId },
        });
        if (winner) {
          this.logger.log(
            `Paystack ref ${transactionId} was recorded concurrently as ${winner.receiptNumber}; returning existing payment.`,
          );
          return winner;
        }
      }
      throw error;
    }

    this.logger.log(
      `Payment successfully recorded from Paystack webhook: ${newPayment.receiptNumber}`,
    );

    // Inside payments.service.ts -> recordVerifiedPayment method

    // ... (after newPayment creation)

    // 4. LOG THE AUDIT TRAIL
    try {
      await this.auditLogs.createLog(
        'PAYMENT_RECEIVED', // Action
        'PAYMENT', // Entity
        { id: realUserId }, // User ID (The one who "owns" the payment or Admin)
        newPayment.id, // Entity ID
        `Received ${rawAmount} GHS for ${memberIdentifier}. Ref: ${transactionId}`,
        { after: data }, // Snapshots: The raw webhook payload (very useful for debugging!)
        undefined, // No request object available in webhook
        undefined, // Transaction client (if not currently in a transaction)
        {
          // Fallback Member Info
          firstName: memberProfile.firstName,
          lastName: memberProfile.lastName,
          email: memberProfile.email,
        },
      );
    } catch (auditError) {
      // We catch this so the payment processing doesn't crash if the log fails
      this.logger.error(
        `Failed to create audit log for Paystack payment ${newPayment.id}`,
        auditError instanceof Error ? auditError.stack : String(auditError),
      );
    }
    return newPayment;
  }

  /**
   * GHS breakdown of a split charge for Payment.metadata.split. Prefers
   * Paystack's own fees_split (exact); when that's absent, reconstructs the
   * subaccount's share from its percentage — Paystack pays the subaccount a
   * clean (100 − percentage)% cut and takes its gateway fee out of the
   * platform's share, so the share itself is still exact.
   */
  private computeSplit(data: PaystackTransactionData): PaymentSplit | null {
    if (!data.subaccount) return null;

    try {
      const parsed =
        typeof data.fees_split === 'string'
          ? (JSON.parse(data.fees_split) as unknown)
          : data.fees_split;
      if (parsed && typeof parsed === 'object') {
        const s = parsed as Record<string, unknown>;
        if (typeof s.subaccount === 'number') {
          return {
            gatewayFee:
              typeof s.paystack === 'number' ? s.paystack / 100 : null,
            platformShare:
              typeof s.integration === 'number' ? s.integration / 100 : 0,
            subaccountShare: s.subaccount / 100,
            estimated: false,
          };
        }
      }
    } catch {
      this.logger.warn(
        `Unparseable fees_split for Paystack ref ${data.reference}; estimating the split instead.`,
      );
    }

    const percentage = data.subaccount.percentage_charge;
    if (typeof percentage !== 'number') return null;

    const gatewayFee = typeof data.fees === 'number' ? data.fees / 100 : null;
    const subaccountShare =
      Math.round(data.amount * (1 - percentage / 100)) / 100;
    return {
      gatewayFee,
      platformShare:
        Math.round(data.amount * (percentage / 100)) / 100 - (gatewayFee ?? 0),
      subaccountShare,
      estimated: true,
    };
  }

  // Get list of all transactions made on paystack
  async getPaystackTransactionsFromDb(filters: {
    paymentType?: string;
    purpose?: string;
    status?: PaymentStatus;
    page?: number;
    perPage?: number;
  }) {
    const { paymentType, purpose, status, page = 1, perPage = 50 } = filters;

    const where = {
      paymentChannel: { not: 'OFFLINE' }, // Only Paystack online transactions
      ...(paymentType && {
        paymentType: { contains: paymentType, mode: 'insensitive' as const },
      }),
      ...(purpose && {
        purpose: { contains: purpose, mode: 'insensitive' as const },
      }),
      ...(status && { paymentStatus: status }),
    };

    const [data, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        skip: (page - 1) * perPage,
        take: perPage,
        include: { member: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        perPage,
        pageCount: Math.ceil(total / perPage),
      },
    };
  }
}
