import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  ForbiddenException, // Added for blocking edits
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AcademicYearsService } from '../academic-years/academic-years.service';
import { ActiveUserPayload } from '../common/types/active-user.type';
import { grossUpForMemberFees, weightedCommissionRate } from '../common/fees';
import { BillType, FeeBearer, Prisma } from '@prisma/client';
import { BillSplitAccountDto } from './dto/create-dues-config.dto';

interface QueryWhere {
  itemName?: { contains: string; mode: 'insensitive' | 'default' };
  year?: string;
  isActive?: boolean;
  type?: BillType;
}

// Shape returned alongside each bill so the UI can label the collection
// account. Deliberately excludes accountNumber/subaccountCode: GET
// /dues-config is public (the anonymous /pay page reads it).
// percentageCharge is included to compute payableAmount (and lets the admin
// UI preview the fee breakdown) — it's a rate, not an account identifier.
const PAYMENT_ACCOUNT_SUMMARY = {
  select: {
    id: true,
    businessName: true,
    bankName: true,
    percentageCharge: true,
  },
} as const;

// Everything a bill read needs: the collection account label plus any
// split-account rows (multi-account bills), largest share first.
const BILL_INCLUDE = {
  paymentAccount: PAYMENT_ACCOUNT_SUMMARY,
  splitAccounts: {
    select: {
      id: true,
      sharePercent: true,
      paymentAccount: PAYMENT_ACCOUNT_SUMMARY,
    },
    orderBy: { sharePercent: 'desc' as const },
  },
} as const;

// Bill row as stored, plus the payer-facing price: equal to `amount` when the
// association bears fees, grossed up (commission + network fee) when the
// member does. Every read/write path returns bills through withPayable so
// the /pay page and member portal can charge the right total.
type BillWithAccount = {
  amount: Prisma.Decimal | null;
  feeBearer: FeeBearer;
  paymentAccount: { percentageCharge: number } | null;
  splitAccounts?: {
    sharePercent: number;
    paymentAccount: { percentageCharge: number };
  }[];
};

function withPayable<T extends BillWithAccount>(
  config: T,
): T & { payableAmount: number | null } {
  const amount = config.amount == null ? null : Number(config.amount);
  // Multi-account bills: the effective commission is the share-weighted
  // average of the accounts' rates; single-account bills use theirs directly.
  const commissionRate = config.splitAccounts?.length
    ? weightedCommissionRate(
        config.splitAccounts.map((s) => ({
          sharePercent: s.sharePercent,
          percentageCharge: s.paymentAccount.percentageCharge,
        })),
      )
    : (config.paymentAccount?.percentageCharge ?? 0) / 100;
  const payableAmount =
    amount !== null && config.feeBearer === FeeBearer.MEMBER
      ? grossUpForMemberFees(amount, commissionRate)
      : amount;
  return { ...config, payableAmount };
}

@Injectable()
export class DuesConfigService {
  private readonly logger = new Logger(DuesConfigService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly academicYearsService: AcademicYearsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  /**
   * Helper: Ensures the operation is only allowed if the configuration
   * belongs to the currently active academic year.
   */
  private async validateIsCurrentYear(configYear: string) {
    const activeAcademicYear = await this.academicYearsService.getActive();

    if (!activeAcademicYear) {
      throw new NotFoundException('No active academic year found.');
    }

    if (configYear !== activeAcademicYear.name) {
      throw new ForbiddenException(
        `Modification denied. Dues configuration for ${configYear} is locked because it is not the current active academic year.`,
      );
    }

    return activeAcademicYear;
  }

  private async syncDatabaseActiveStatus(activeYearLabel: string) {
    // 1. Set all records that match the current year to isActive: true
    await this.prisma.billConfiguration.updateMany({
      where: {
        year: activeYearLabel,
        isActive: false, // Only update if it's currently wrong
      },
      data: { isActive: true },
    });

    // 2. Set all records that DO NOT match the current year to isActive: false
    await this.prisma.billConfiguration.updateMany({
      where: {
        year: { not: activeYearLabel },
        isActive: true, // Only update if it's currently wrong
      },
      data: { isActive: false },
    });
  }

  /**
   * Helper: Rejects a paymentAccountId that doesn't exist or is deactivated.
   * Falsy values pass through untouched (update treats them as "unchanged").
   */
  private async validatePaymentAccount(
    paymentAccountId: string | null | undefined,
  ) {
    if (!paymentAccountId) return;

    const account = await this.prisma.paymentAccount.findUnique({
      where: { id: paymentAccountId },
    });

    if (!account) {
      throw new BadRequestException('Selected payment account was not found.');
    }
    if (!account.isActive) {
      throw new BadRequestException(
        'Selected payment account is deactivated and cannot collect new bills.',
      );
    }
  }

  /**
   * Helper: validates a multi-account split — unique, existing, active
   * accounts whose shares sum to 100 (% of the association's net).
   */
  private async validateSplitAccounts(splits: BillSplitAccountDto[]) {
    const ids = splits.map((s) => s.paymentAccountId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'Each payment account may appear only once in a split.',
      );
    }

    const shareSum = splits.reduce((sum, s) => sum + s.sharePercent, 0);
    if (Math.abs(shareSum - 100) > 0.01) {
      throw new BadRequestException(
        `Split shares must add up to 100% — currently ${shareSum.toFixed(2)}%.`,
      );
    }

    const accounts = await this.prisma.paymentAccount.findMany({
      where: { id: { in: ids } },
      select: { id: true, isActive: true, businessName: true },
    });
    for (const id of ids) {
      const account = accounts.find((a) => a.id === id);
      if (!account) {
        throw new BadRequestException(
          'A selected payment account was not found.',
        );
      }
      if (!account.isActive) {
        throw new BadRequestException(
          `${account.businessName} is deactivated and cannot collect new bills.`,
        );
      }
    }
  }

  async findSpecificItem(year: string, itemName: string) {
    const cleanYear = decodeURIComponent(year).trim();
    const cleanName = decodeURIComponent(itemName).trim();

    const config = await this.prisma.billConfiguration.findFirst({
      where: {
        year: cleanYear,
        itemName: cleanName,
      },
      include: BILL_INCLUDE,
    });

    if (!config) {
      throw new NotFoundException(
        `Config "${cleanName}" for year ${cleanYear} not found.`,
      );
    }
    return withPayable(config);
  }

  async create(dto: CreateDuesConfigDto, activeUser: ActiveUserPayload) {
    const activeAcademicYear = await this.academicYearsService.getActive();
    if (!activeAcademicYear) {
      throw new NotFoundException('No active academic year found.');
    }

    const yearLabel = activeAcademicYear.name;

    // Check if already exists
    const existing = await this.prisma.billConfiguration.findFirst({
      where: { year: yearLabel, itemName: dto.itemName.trim() },
    });

    if (existing) {
      throw new ConflictException(
        `${dto.itemName} already exists for ${yearLabel}`,
      );
    }

    // Multi-account bills: validate the split and mirror its largest share
    // into paymentAccountId (kept as the bill's primary account).
    const { splitAccounts, ...scalarDto } = dto;
    if (splitAccounts?.length) {
      await this.validateSplitAccounts(splitAccounts);
      scalarDto.paymentAccountId = splitAccounts[0].paymentAccountId;
    } else {
      await this.validatePaymentAccount(dto.paymentAccountId);
    }

    // CREATE: Explicitly set isActive to true
    const config = await this.prisma.billConfiguration.create({
      data: {
        ...scalarDto,
        year: yearLabel,
        itemName: dto.itemName.trim(),
        levels: dto.levels ?? [],
        isActive: true,
        ...(splitAccounts?.length
          ? {
              splitAccounts: {
                create: splitAccounts.map((s) => ({
                  paymentAccountId: s.paymentAccountId,
                  sharePercent: s.sharePercent,
                })),
              },
            }
          : {}),
      },
      include: BILL_INCLUDE,
    });

    // Run sync to make sure any old years are set to false
    // (In case the academic year just changed)
    await this.syncDatabaseActiveStatus(yearLabel);

    // Audit Log...
    void this.auditLogs.createLog(
      'CREATE',
      'DUES_CONFIG',
      activeUser,
      config.id,
      `Created ${config.itemName}`,
    );

    this.logger.log(
      `Dues configuration created: ${config.itemName} for ${yearLabel}`,
    );

    return withPayable(config);
  }

  async update(
    year: string,
    itemName: string,
    dto: UpdateDuesConfigDto,
    activeUser: ActiveUserPayload,
  ) {
    // 1. Find the specific record
    const config = await this.findSpecificItem(year, itemName);

    // 2. Requirement: Disable editing of previous years
    await this.validateIsCurrentYear(config.year);

    // Split semantics on update: undefined leaves the existing split rows
    // untouched, null clears them (back to a single-account bill), and an
    // array replaces them wholesale.
    const splitAccounts = dto.splitAccounts;
    let primaryFromSplit: string | undefined;
    if (splitAccounts?.length) {
      await this.validateSplitAccounts(splitAccounts);
      primaryFromSplit = splitAccounts[0].paymentAccountId;
    } else {
      await this.validatePaymentAccount(dto.paymentAccountId);
    }

    // 3. Update using the ID
    const updatedConfig = await this.prisma.billConfiguration.update({
      where: { id: config.id },
      data: {
        amount: dto.amount,
        itemName: dto.itemName?.trim(),
        levels: dto.levels,
        type: dto.type,
        feeBearer: dto.feeBearer,
        // Bills always keep a collection account: omitted/null leaves the
        // existing one unchanged (PartialType lets null through validation).
        // A new split's largest share becomes the primary account.
        paymentAccountId: primaryFromSplit ?? dto.paymentAccountId ?? undefined,
        ...(splitAccounts !== undefined
          ? {
              splitAccounts: {
                deleteMany: {},
                ...(splitAccounts?.length
                  ? {
                      create: splitAccounts.map((s) => ({
                        paymentAccountId: s.paymentAccountId,
                        sharePercent: s.sharePercent,
                      })),
                    }
                  : {}),
              },
            }
          : {}),
      },
      include: BILL_INCLUDE,
    });

    void this.auditLogs
      .createLog(
        'UPDATE',
        'DUES_CONFIG',
        activeUser,
        updatedConfig.id,
        `Updated ${updatedConfig.itemName} for ${updatedConfig.year}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for dues config mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(
      `Dues configuration updated: ${updatedConfig.itemName} for ${updatedConfig.year}`,
    );

    return withPayable(updatedConfig);
  }

  async remove(year: string, itemName: string, activeUser: ActiveUserPayload) {
    const config = await this.findSpecificItem(year, itemName);

    // Requirement: Disable deleting of previous years
    await this.validateIsCurrentYear(config.year);

    await this.prisma.billConfiguration.delete({
      where: { id: config.id },
    });

    void this.auditLogs
      .createLog(
        'DELETE',
        'DUES_CONFIG',
        activeUser,
        config.id,
        `Deleted ${config.itemName} for ${config.year}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for dues config mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(
      `Dues configuration deleted: ${config.itemName} for ${config.year}`,
    );
  }

  async findByYear(year: string) {
    const cleanYear = decodeURIComponent(year).trim();
    const configs = await this.prisma.billConfiguration.findMany({
      where: { year: cleanYear },
      include: BILL_INCLUDE,
    });

    if (!configs || configs.length === 0) {
      throw new NotFoundException(
        `No dues configurations found for ${cleanYear}.`,
      );
    }

    return configs.map(withPayable);
  }

  async findById(id: string) {
    const config = await this.prisma.billConfiguration.findUnique({
      where: { id },
      include: BILL_INCLUDE,
    });

    if (!config) {
      throw new NotFoundException(
        `Dues configuration with ID ${id} not found.`,
      );
    }

    return withPayable(config);
  }

  async findAll(filters: {
    search?: string;
    year?: string;
    isActive?: boolean;
    type?: BillType;
  }) {
    const activeYearRecord = await this.academicYearsService.getActive();
    const currentActiveYearLabel = activeYearRecord?.name;

    // Trigger sync in the background (don't 'await' if you want it to be faster,
    // or 'await' to ensure the DB is updated before the return)
    if (currentActiveYearLabel) {
      await this.syncDatabaseActiveStatus(currentActiveYearLabel);
    }

    const { search, year, isActive, type } = filters;
    const where: QueryWhere = {};

    if (search) {
      where.itemName = { contains: search, mode: 'insensitive' };
    }
    if (year) {
      where.year = year;
    }
    if (isActive !== undefined) {
      where.isActive = isActive;
    }
    if (type) {
      where.type = type;
    }

    const configs = await this.prisma.billConfiguration.findMany({
      where,
      orderBy: { year: 'desc' },
      include: BILL_INCLUDE,
    });
    return configs.map(withPayable);
  }

  async getActive() {
    const activeConfig = await this.prisma.billConfiguration.findFirst({
      where: { isActive: true },
      include: BILL_INCLUDE,
    });

    if (!activeConfig) {
      throw new NotFoundException(
        'No active dues configuration found. Please set a year as active.',
      );
    }

    return withPayable(activeConfig);
  }

  // Shared guards for both sides of a selective-bill assignment: the bill has
  // to exist, be SELECTIVE, and belong to the current year (assignments on a
  // closed year would silently rewrite settled history).
  private async loadAssignableBill(configId: string, memberIds: string[]) {
    const config = await this.findById(configId);

    if (config.type !== BillType.SELECTIVE) {
      throw new BadRequestException(
        'Only bills of type SELECTIVE can be manually assigned to specific members.',
      );
    }

    await this.validateIsCurrentYear(config.year);

    if (!memberIds || memberIds.length === 0) {
      throw new BadRequestException('No members provided.');
    }

    return config;
  }

  async assignSelectiveBill(
    configId: string,
    memberIds: string[],
    activeUser: ActiveUserPayload,
  ) {
    const config = await this.loadAssignableBill(configId, memberIds);

    // Verify the members exist before inserting. createMany would otherwise
    // happily write rows for ids that match nothing, and those orphans then
    // break the debtor queries that join through the member relation.
    const ids = [...new Set(memberIds)];
    const found = await this.prisma.member.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });

    if (found.length !== ids.length) {
      const known = new Set(found.map((m) => m.id));
      const unknown = ids.filter((id) => !known.has(id));
      throw new BadRequestException(
        `Unknown member ${unknown.length === 1 ? 'id' : 'ids'}: ${unknown.join(', ')}`,
      );
    }

    // count is NEWLY inserted rows only (skipDuplicates), so on its own it
    // reads as "assigned to 0 members" when re-submitting an unchanged list.
    const assignments = await this.prisma.memberBill.createMany({
      data: ids.map((memberId) => ({
        billConfigurationId: configId,
        memberId,
      })),
      skipDuplicates: true,
    });

    const newlyAssigned = assignments.count;
    const alreadyAssigned = ids.length - newlyAssigned;
    const totalAssigned = await this.prisma.memberBill.count({
      where: { billConfigurationId: configId },
    });

    void this.auditLogs
      .createLog(
        'CREATE',
        'SELECTIVE_BILL_ASSIGNMENT',
        activeUser,
        configId,
        `Assigned selective bill "${config.itemName}" to ${newlyAssigned} member(s) (${alreadyAssigned} already assigned): ${ids.join(', ')}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for selective bill assignment',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(
      `Assigned selective bill "${config.itemName}" to ${newlyAssigned} member(s); ${totalAssigned} now assigned.`,
    );

    return {
      message:
        alreadyAssigned > 0
          ? `Assigned ${newlyAssigned} new member(s); ${alreadyAssigned} were already assigned.`
          : `Successfully assigned to ${newlyAssigned} member(s).`,
      assignedCount: newlyAssigned,
      alreadyAssigned,
      totalAssigned,
    };
  }

  async unassignSelectiveBill(
    configId: string,
    memberIds: string[],
    activeUser: ActiveUserPayload,
  ) {
    const config = await this.loadAssignableBill(configId, memberIds);

    const ids = [...new Set(memberIds)];
    const removed = await this.prisma.memberBill.deleteMany({
      where: { billConfigurationId: configId, memberId: { in: ids } },
    });

    const totalAssigned = await this.prisma.memberBill.count({
      where: { billConfigurationId: configId },
    });

    void this.auditLogs
      .createLog(
        'DELETE',
        'SELECTIVE_BILL_ASSIGNMENT',
        activeUser,
        configId,
        `Unassigned selective bill "${config.itemName}" from ${removed.count} member(s): ${ids.join(', ')}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for selective bill unassignment',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(
      `Unassigned selective bill "${config.itemName}" from ${removed.count} member(s); ${totalAssigned} still assigned.`,
    );

    return {
      message: `Removed ${removed.count} member(s) from this bill.`,
      removedCount: removed.count,
      totalAssigned,
    };
  }
}
