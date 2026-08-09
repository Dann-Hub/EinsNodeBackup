import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PaystackService } from '../payments/paystack.service';
import { ActiveUserPayload } from '../common/types/active-user.type';
import { CreatePaymentAccountDto } from './dto/create-payment-account.dto';
import { UpdatePaymentAccountDto } from './dto/update-payment-account.dto';
import { BankChannel } from './dto/list-banks-query.dto';
import { PaymentSplit, PaystackSettlement } from '../payments/payments.types';

const GHANA_CURRENCY = 'GHS';
// The platform's cut on every split payment is fixed; it is not
// configurable per account and never exposed to the admin UI.
const SUBACCOUNT_PERCENTAGE_CHARGE = 5;

// Stats sum every settlement batch, so they walk Paystack's pagination —
// capped so one busy account can't turn a stats call into dozens of
// round-trips (1,000 batches ≈ years of weekly payouts).
const SETTLEMENT_PAGE_SIZE = 100;
const MAX_SETTLEMENT_PAGES = 10;

// Cents-precision rounding for GHS sums built up in floating point.
const roundMoney = (value: number) => Math.round(value * 100) / 100;

@Injectable()
export class PaymentAccountsService {
  private readonly logger = new Logger(PaymentAccountsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly paystackService: PaystackService,
  ) {}

  async listBanks(channel: BankChannel = 'mobile_money') {
    return this.paystackService.listBanks({
      country: 'ghana',
      // Paystack's Ghana channel types: mobile-money wallets vs GhIPSS banks.
      type: channel === 'bank' ? 'ghipss' : 'mobile_money',
      // Without the currency filter Paystack returns USD variants of the
      // same banks, duplicating bank codes in the list.
      currency: GHANA_CURRENCY,
    });
  }

  async resolveAccount(accountNumber: string, bankCode: string) {
    return this.paystackService.resolveAccount(accountNumber, bankCode);
  }

  async findAll() {
    const accounts = await this.prisma.paymentAccount.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      accounts.map((account) => this.syncVerification(account)),
    );
  }

  // Slim active-account list for pickers (e.g. choosing a bill's collection
  // account). Exposes labels only — no subaccount codes or Paystack payloads —
  // so it's safe for non-admin bill managers.
  findOptions() {
    return this.prisma.paymentAccount.findMany({
      where: { isActive: true },
      select: {
        id: true,
        businessName: true,
        bankName: true,
        accountNumber: true,
        // Lets the bill form preview the payer's grossed-up total when the
        // member bears the fees.
        percentageCharge: true,
      },
      orderBy: { businessName: 'asc' },
    });
  }

  async findOne(id: string) {
    const account = await this.prisma.paymentAccount.findUnique({
      where: { id },
    });

    if (!account) {
      throw new NotFoundException(`Payment account ${id} not found.`);
    }

    return this.syncVerification(account);
  }

  /**
   * Headline numbers for the account detail page. `netReceived` — the sum of
   * what the subaccount was actually owed per charge, after the gateway fee
   * and the platform's percentage cut — is the figure comparable to what
   * Paystack's settlement API reports paid out / pending; `totalReceived` is
   * the gross charge volume. Splits stored per payment at record time are
   * exact; rows without one are reconstructed from the account's current
   * percentage (`hasEstimates` flags when any were).
   */
  async getStats(id: string) {
    const account = await this.getAccountOrThrow(id);

    const [payments, settlements] = await Promise.all([
      this.prisma.payment.findMany({
        where: await this.transactionsWhere(id),
        select: { amount: true, metadata: true },
      }),
      this.fetchAllSettlements(account.subaccountCode),
    ]);

    let totalReceived = 0;
    let netReceived = 0;
    let gatewayFees = 0;
    let platformShare = 0;
    let hasEstimates = false;
    for (const payment of payments) {
      const gross = Number(payment.amount);
      const split =
        this.readStoredSplit(payment.metadata) ??
        this.estimateSplit(gross, account.percentageCharge);
      totalReceived += gross;
      netReceived += split.subaccountShare;
      gatewayFees += split.gatewayFee ?? 0;
      platformShare += split.platformShare;
      if (split.estimated) hasEstimates = true;
    }

    let totalSettled = 0;
    let settledCount = 0;
    let lastSettlementDate: string | null = null;

    for (const s of settlements ?? []) {
      if (s.status === 'success') {
        totalSettled += (s.effective_amount ?? s.total_amount ?? 0) / 100;
        settledCount += 1;
        if (
          s.settlement_date &&
          (!lastSettlementDate || s.settlement_date > lastSettlementDate)
        ) {
          lastSettlementDate = s.settlement_date;
        }
      }
    }

    // Everything the account has earned that Paystack hasn't paid out yet.
    // Derived from our own net figure rather than summing Paystack's
    // pending/processing batches, which would miss charges Paystack hasn't
    // batched into a settlement at all. Clamped: fee rounding on estimated
    // rows can push the difference a few pesewas below zero.
    const pendingSettlement = Math.max(
      0,
      roundMoney(netReceived - totalSettled),
    );

    return {
      totalReceived: roundMoney(totalReceived),
      netReceived: roundMoney(netReceived),
      gatewayFees: roundMoney(gatewayFees),
      // For estimated rows the gateway fee is unknown and stays inside the
      // platform share, so this can slightly overstate the platform's take.
      platformShare: roundMoney(platformShare),
      hasEstimates,
      transactionCount: payments.length,
      // Null when Paystack's settlement API was unreachable, so the UI can
      // say "unavailable" instead of a misleading zero.
      settlements: settlements
        ? {
            totalSettled: roundMoney(totalSettled),
            settledCount,
            pendingSettlement,
            lastSettlementDate,
          }
        : null,
    };
  }

  /** One page of Paystack payout batches for the account, amounts in GHS. */
  async listSettlements(id: string, page = 1, perPage = 20) {
    const account = await this.getAccountOrThrow(id);

    const response = await this.paystackService.listSettlements({
      subaccount: account.subaccountCode,
      page,
      perPage,
    });

    return {
      data: response.data.map((s) => ({
        id: s.id,
        status: s.status,
        currency: s.currency,
        totalAmount: (s.total_amount ?? 0) / 100,
        totalFees: (s.total_fees ?? 0) / 100,
        effectiveAmount: (s.effective_amount ?? 0) / 100,
        settlementDate: s.settlement_date,
        settledBy: s.settled_by,
        domain: s.domain,
        createdAt: s.createdAt ?? null,
      })),
      meta: response.meta ?? {
        total: response.data.length,
        page,
        perPage,
        pageCount: 1,
      },
    };
  }

  /** One page of the payments charged into the account, newest first. */
  async listTransactions(id: string, page = 1, perPage = 20) {
    const account = await this.getAccountOrThrow(id);
    const where = await this.transactionsWhere(id);

    const [total, payments] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        orderBy: { paymentDate: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          member: {
            select: {
              firstName: true,
              lastName: true,
              indexNumber: true,
              referenceNumber: true,
            },
          },
        },
      }),
    ]);

    return {
      data: payments.map((payment) => ({
        ...payment,
        split:
          this.readStoredSplit(payment.metadata) ??
          this.estimateSplit(Number(payment.amount), account.percentageCharge),
      })),
      meta: {
        total,
        page,
        perPage,
        pageCount: Math.max(1, Math.ceil(total / perPage)),
      },
    };
  }

  /** The split recorded on the payment at charge time, if any. */
  private readStoredSplit(metadata: Prisma.JsonValue): PaymentSplit | null {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      return null;
    }
    const split = (metadata as { split?: unknown }).split;
    if (!split || typeof split !== 'object' || Array.isArray(split)) {
      return null;
    }
    const s = split as Record<string, unknown>;
    if (typeof s.subaccountShare !== 'number') return null;
    return {
      gatewayFee: typeof s.gatewayFee === 'number' ? s.gatewayFee : null,
      platformShare: typeof s.platformShare === 'number' ? s.platformShare : 0,
      subaccountShare: s.subaccountShare,
      estimated: s.estimated === true,
    };
  }

  /**
   * Fallback for rows recorded before splits were stored: the subaccount's
   * cut is a clean (100 − percentage)% of gross, but the gateway fee is
   * unknown, so it stays inside the platform share.
   */
  private estimateSplit(gross: number, percentageCharge: number): PaymentSplit {
    const subaccountShare = roundMoney(gross * (1 - percentageCharge / 100));
    return {
      gatewayFee: null,
      platformShare: roundMoney(gross - subaccountShare),
      subaccountShare,
      estimated: true,
    };
  }

  // Plain existence check — unlike findOne this never round-trips to
  // Paystack, so the stats/settlements/transactions endpoints don't pay
  // for a verification sync they don't display.
  private async getAccountOrThrow(id: string) {
    const account = await this.prisma.paymentAccount.findUnique({
      where: { id },
    });
    if (!account) {
      throw new NotFoundException(`Payment account ${id} not found.`);
    }
    return account;
  }

  /**
   * Which payments belong to this account. New rows carry the link directly
   * (recordVerifiedPayment stores Paystack's subaccount at record time); rows
   * recorded before that column existed fall back to "online payment for a
   * bill currently pointing at this account" — best-effort, and only for
   * legacy rows, so repointing a bill never rewrites linked history.
   */
  private async transactionsWhere(
    accountId: string,
  ): Promise<Prisma.PaymentWhereInput> {
    const bills = await this.prisma.billConfiguration.findMany({
      where: { paymentAccountId: accountId },
      select: { year: true, itemName: true },
    });

    const legacyMatches: Prisma.PaymentWhereInput[] = bills.map((bill) => ({
      paymentAccountId: null,
      paymentMethod: 'ONLINE',
      academicYear: bill.year,
      // Bill lookup at charge time is case-insensitive too (see
      // PaymentsService.initializePayment).
      paymentType: { equals: bill.itemName, mode: 'insensitive' },
    }));

    return { OR: [{ paymentAccountId: accountId }, ...legacyMatches] };
  }

  /**
   * Every settlement batch for the subaccount, or null when Paystack is
   * unreachable — the caller distinguishes "no settlements yet" from
   * "couldn't ask".
   */
  private async fetchAllSettlements(
    subaccountCode: string,
  ): Promise<PaystackSettlement[] | null> {
    const all: PaystackSettlement[] = [];
    try {
      for (let page = 1; page <= MAX_SETTLEMENT_PAGES; page++) {
        const response = await this.paystackService.listSettlements({
          subaccount: subaccountCode,
          page,
          perPage: SETTLEMENT_PAGE_SIZE,
        });
        all.push(...response.data);
        const pageCount = response.meta?.pageCount ?? 1;
        if (page >= pageCount || response.data.length < SETTLEMENT_PAGE_SIZE) {
          break;
        }
      }
    } catch (error) {
      this.logger.warn(
        `Could not fetch settlements for ${subaccountCode}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
    return all;
  }

  /**
   * Paystack sets is_verified on their side once they've confirmed the
   * settlement account; there's no webhook for it, so we poll their
   * subaccount endpoint on every list/fetch and reconcile our copy. The
   * percentage charge is reconciled the same way — accounts created outside
   * this app (or edited on the Paystack dashboard) can differ from the fixed
   * 5%, and estimated transaction splits depend on the true value.
   */
  private async syncVerification(
    account: Prisma.PaymentAccountGetPayload<object>,
  ) {
    try {
      const remote = await this.paystackService.getSubaccount(
        account.subaccountCode,
      );

      const remotePercentage =
        typeof remote.percentage_charge === 'number'
          ? remote.percentage_charge
          : account.percentageCharge;
      if (
        remote.is_verified !== account.isVerified ||
        remotePercentage !== account.percentageCharge
      ) {
        return await this.prisma.paymentAccount.update({
          where: { id: account.id },
          data: {
            isVerified: remote.is_verified,
            percentageCharge: remotePercentage,
          },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Could not sync verification status for ${account.subaccountCode}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return account;
  }

  async create(
    dto: CreatePaymentAccountDto,
    activeUser: ActiveUserPayload,
    req?: Request,
  ) {
    const resolved = await this.paystackService.resolveAccount(
      dto.accountNumber,
      dto.settlementBank,
    );

    const subaccount = await this.paystackService.createSubaccount({
      business_name: dto.businessName,
      settlement_bank: dto.settlementBank,
      account_number: dto.accountNumber,
      percentage_charge: SUBACCOUNT_PERCENTAGE_CHARGE,
      description: dto.description,
      currency: GHANA_CURRENCY,
    });

    let account;
    try {
      account = await this.prisma.paymentAccount.create({
        data: {
          subaccountCode: subaccount.subaccount_code,
          businessName: dto.businessName,
          description: dto.description,
          settlementBank: dto.settlementBank,
          bankName: dto.bankName,
          accountNumber: dto.accountNumber,
          accountName: resolved.account_name,
          percentageCharge: SUBACCOUNT_PERCENTAGE_CHARGE,
          currency: GHANA_CURRENCY,
          isVerified: subaccount.is_verified ?? false,
          paystackId: subaccount.id ?? null,
          bankId: subaccount.bank ?? null,
          domain: subaccount.domain ?? null,
          product: subaccount.product ?? null,
          integrationId: subaccount.integration ?? null,
          settlementSchedule: subaccount.settlement_schedule ?? null,
          managedByIntegration: subaccount.managed_by_integration ?? null,
          migrated: subaccount.migrate ?? null,
          metadata: subaccount as unknown as Prisma.InputJsonValue,
          createdById: activeUser.id,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A payment account for this bank account already exists.',
        );
      }
      throw error;
    }

    void this.auditLogs
      .createLog(
        'CREATE',
        'PaymentAccount',
        activeUser,
        account.subaccountCode,
        `Created payment account "${account.businessName}" (${account.bankName})`,
        { after: account },
        req,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for payment account creation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(
      `Payment account created: ${account.subaccountCode} (${account.businessName})`,
    );

    return account;
  }

  async update(
    id: string,
    dto: UpdatePaymentAccountDto,
    activeUser: ActiveUserPayload,
    req?: Request,
  ) {
    const existing = await this.prisma.paymentAccount.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Payment account ${id} not found.`);
    }

    const settlementChanged =
      dto.settlementBank !== undefined || dto.accountNumber !== undefined;
    const settlementBank = dto.settlementBank ?? existing.settlementBank;
    const accountNumber = dto.accountNumber ?? existing.accountNumber;

    // Re-resolve whenever the settlement destination changes, so accountName
    // keeps confirming the account belongs to who the admin thinks it does.
    let accountName = existing.accountName;
    if (settlementChanged) {
      // Catch duplicates before Paystack is touched — hitting the unique
      // constraint after the remote update would leave the two out of sync.
      const duplicate = await this.prisma.paymentAccount.findUnique({
        where: {
          settlementBank_accountNumber_currency: {
            settlementBank,
            accountNumber,
            currency: existing.currency,
          },
        },
        select: { id: true },
      });
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException(
          'A payment account for this bank account already exists.',
        );
      }

      const resolved = await this.paystackService.resolveAccount(
        accountNumber,
        settlementBank,
      );
      accountName = resolved.account_name;
    }

    const paystackPayload: Partial<{
      business_name: string;
      settlement_bank: string;
      account_number: string;
      description: string;
      active: boolean;
    }> = {};
    if (dto.businessName !== undefined)
      paystackPayload.business_name = dto.businessName;
    if (dto.description !== undefined)
      paystackPayload.description = dto.description;
    if (dto.isActive !== undefined) paystackPayload.active = dto.isActive;
    if (settlementChanged) {
      // Paystack wants the pair together even when only one side changed.
      paystackPayload.settlement_bank = settlementBank;
      paystackPayload.account_number = accountNumber;
    }

    const subaccount = await this.paystackService.updateSubaccount(
      existing.subaccountCode,
      paystackPayload,
    );

    let updated;
    try {
      updated = await this.prisma.paymentAccount.update({
        where: { id },
        data: {
          businessName: dto.businessName ?? existing.businessName,
          description: dto.description ?? existing.description,
          isActive: dto.isActive ?? existing.isActive,
          settlementBank,
          bankName: dto.bankName ?? existing.bankName,
          accountNumber,
          accountName,
          isVerified: subaccount.is_verified ?? existing.isVerified,
          paystackId: subaccount.id ?? existing.paystackId,
          bankId: subaccount.bank ?? existing.bankId,
          domain: subaccount.domain ?? existing.domain,
          product: subaccount.product ?? existing.product,
          integrationId: subaccount.integration ?? existing.integrationId,
          settlementSchedule:
            subaccount.settlement_schedule ?? existing.settlementSchedule,
          managedByIntegration:
            subaccount.managed_by_integration ?? existing.managedByIntegration,
          migrated: subaccount.migrate ?? existing.migrated,
          metadata: subaccount as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A payment account for this bank account already exists.',
        );
      }
      throw error;
    }

    void this.auditLogs
      .createLog(
        'UPDATE',
        'PaymentAccount',
        activeUser,
        updated.subaccountCode,
        `Updated payment account "${updated.businessName}"`,
        { before: existing, after: updated },
        req,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for payment account update',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Payment account updated: ${updated.subaccountCode}`);

    return updated;
  }
}
