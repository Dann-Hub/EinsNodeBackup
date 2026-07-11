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
import { PaystackSettlement } from '../payments/payments.types';

const GHANA_CURRENCY = 'GHS';
// The platform's cut on every split payment is fixed; it is not
// configurable per account and never exposed to the admin UI.
const SUBACCOUNT_PERCENTAGE_CHARGE = 5;

// Stats sum every settlement batch, so they walk Paystack's pagination —
// capped so one busy account can't turn a stats call into dozens of
// round-trips (1,000 batches ≈ years of weekly payouts).
const SETTLEMENT_PAGE_SIZE = 100;
const MAX_SETTLEMENT_PAGES = 10;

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
   * Headline numbers for the account detail page: gross volume charged into
   * the subaccount (from our own payment records) next to what Paystack has
   * actually paid out (from their settlement API). The two are deliberately
   * different bases — settlements are net of Paystack fees and the platform's
   * percentage cut, so "received minus settled" is not meant to reach zero.
   */
  async getStats(id: string) {
    const account = await this.getAccountOrThrow(id);

    const [received, settlements] = await Promise.all([
      this.prisma.payment.aggregate({
        where: await this.transactionsWhere(id),
        _sum: { amount: true },
        _count: true,
      }),
      this.fetchAllSettlements(account.subaccountCode),
    ]);

    let totalSettled = 0;
    let settledCount = 0;
    let pendingSettlement = 0;
    let pendingCount = 0;
    let lastSettlementDate: string | null = null;

    for (const s of settlements ?? []) {
      const amount = (s.effective_amount ?? s.total_amount ?? 0) / 100;
      if (s.status === 'success') {
        totalSettled += amount;
        settledCount += 1;
        if (
          s.settlement_date &&
          (!lastSettlementDate || s.settlement_date > lastSettlementDate)
        ) {
          lastSettlementDate = s.settlement_date;
        }
      } else if (s.status !== 'failed') {
        // pending/processing: Paystack has batched the money but not paid
        // it out yet — the "to be settled" figure.
        pendingSettlement += amount;
        pendingCount += 1;
      }
    }

    return {
      totalReceived: Number(received._sum.amount ?? 0),
      transactionCount: received._count,
      // Null when Paystack's settlement API was unreachable, so the UI can
      // say "unavailable" instead of a misleading zero.
      settlements: settlements
        ? {
            totalSettled,
            settledCount,
            pendingSettlement,
            pendingCount,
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
    await this.getAccountOrThrow(id);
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
      data: payments,
      meta: {
        total,
        page,
        perPage,
        pageCount: Math.max(1, Math.ceil(total / perPage)),
      },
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
   * subaccount endpoint on every list/fetch and reconcile our copy.
   */
  private async syncVerification(
    account: Prisma.PaymentAccountGetPayload<object>,
  ) {
    try {
      const remote = await this.paystackService.getSubaccount(
        account.subaccountCode,
      );

      if (remote.is_verified !== account.isVerified) {
        return await this.prisma.paymentAccount.update({
          where: { id: account.id },
          data: { isVerified: remote.is_verified },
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

    // Paystack's subaccount update only supports these fields — settlement
    // details (bank/account number) can't be changed in place.
    const paystackPayload: Partial<{
      business_name: string;
      description: string;
      active: boolean;
    }> = {};
    if (dto.businessName !== undefined)
      paystackPayload.business_name = dto.businessName;
    if (dto.description !== undefined)
      paystackPayload.description = dto.description;
    if (dto.isActive !== undefined) paystackPayload.active = dto.isActive;

    const subaccount = await this.paystackService.updateSubaccount(
      existing.subaccountCode,
      paystackPayload,
    );

    const updated = await this.prisma.paymentAccount.update({
      where: { id },
      data: {
        businessName: dto.businessName ?? existing.businessName,
        description: dto.description ?? existing.description,
        isActive: dto.isActive ?? existing.isActive,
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
