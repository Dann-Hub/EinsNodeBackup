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

const GHANA_CURRENCY = 'GHS';
// The platform's cut on every split payment is fixed; it is not
// configurable per account and never exposed to the admin UI.
const SUBACCOUNT_PERCENTAGE_CHARGE = 5;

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
