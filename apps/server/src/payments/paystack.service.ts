import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import * as crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service'; // Adjust path if needed
import {
  PaystackInitializeResponse,
  PaystackBank,
  PaystackResolveAccountResponse,
  PaystackSubaccount,
  PaystackListResponse,
  PaystackSettlement,
  PaystackSingleResponse,
  PaystackTransactionData,
} from './payments.types';

// One transaction as Paystack's REST API returns it. Their payload is
// snake_case throughout (paid_at, gateway_response) — mirroring that exactly
// matters, since a camelCase typo here reads as undefined rather than failing.
// The index signature is what lets the whole object satisfy Prisma's Json input
// when it's stored verbatim in PaystackTransaction.rawPayload.
interface PaystackApiTransaction {
  [key: string]: any;
  id: number;
  reference: string;
  status: string;
  gateway_response: string;
  channel: string | null;
  currency: string;
  amount: number;
  fees: number;
  paid_at: string | null;
  metadata?: {
    [key: string]: any;
    memberIdentifier?: string;
    academicYear?: string;
    paymentType?: string;
  };
}

// Sync walks Paystack's whole transaction history one page at a time. The cap
// bounds a single request: Cloud Run kills a long request mid-loop and there's
// no transaction wrapper, so an unbounded walk would leave a partial import
// with no signal that it stopped early.
const SYNC_PER_PAGE = 50;
const SYNC_MAX_PAGES = 200;

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 200;

@Injectable()
export class PaystackService {
  private readonly logger = new Logger(PaystackService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly prisma: PrismaService,
  ) {}

  async initialize(
    email: string,
    amount: number,
    metadata: Record<string, unknown>,
    options?: {
      subaccount?: string;
      transactionChargePesewas?: number;
      split?: Record<string, unknown>;
    },
  ) {
    const response = await fetch(
      'https://api.paystack.co/transaction/initialize',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: Math.round(amount * 100),
          metadata,
          ...(options?.split ? { split: options.split } : {}),
          ...(options?.subaccount && !options?.split
            ? { subaccount: options.subaccount }
            : {}),
          ...(options?.transactionChargePesewas && !options?.split
            ? { transaction_charge: options.transactionChargePesewas }
            : {}),
        }),
      },
    );

    if (!response.ok) {
      this.logger.error(
        `Paystack transaction initialize failed: HTTP ${response.status} for ${email}, amount ${amount}`,
      );
      throw new Error('Failed to initialize Paystack transaction');
    }

    const responseData = (await response.json()) as PaystackInitializeResponse;

    this.logger.log(
      `Paystack transaction initialized for ${email}: ref=${responseData.data?.reference}`,
    );

    return responseData.data;
  }

  async verifyTransaction(reference: string): Promise<PaystackTransactionData> {
    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
      },
    );

    if (!response.ok) {
      this.logger.error(
        `Paystack transaction verify failed: HTTP ${response.status} for ref=${reference}`,
      );
      throw new Error('Failed to verify Paystack transaction');
    }

    const responseData =
      (await response.json()) as PaystackSingleResponse<PaystackTransactionData>;
    return responseData.data;
  }

  async listBanks(params: {
    country: string;
    type?: string;
    currency?: string;
  }): Promise<PaystackBank[]> {
    const query = new URLSearchParams({ country: params.country });
    if (params.type) query.set('type', params.type);
    if (params.currency) query.set('currency', params.currency);

    const response = await fetch(
      `https://api.paystack.co/bank?${query.toString()}`,
      {
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
      },
    );

    if (!response.ok) {
      this.logger.error(`Paystack bank list failed: HTTP ${response.status}`);
      throw new Error('Failed to fetch Paystack bank list');
    }

    const responseData =
      (await response.json()) as PaystackListResponse<PaystackBank>;
    return responseData.data;
  }

  async resolveAccount(accountNumber: string, bankCode: string) {
    const query = new URLSearchParams({
      account_number: accountNumber,
      bank_code: bankCode,
    });

    const response = await fetch(
      `https://api.paystack.co/bank/resolve?${query.toString()}`,
      {
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
      },
    );

    if (!response.ok) {
      this.logger.error(
        `Paystack account resolve failed: HTTP ${response.status} for bank ${bankCode}`,
      );
      throw new Error('Failed to resolve account details');
    }

    const responseData =
      (await response.json()) as PaystackResolveAccountResponse;
    return responseData.data;
  }

  async createSubaccount(payload: {
    business_name: string;
    settlement_bank: string;
    account_number: string;
    percentage_charge: number;
    description?: string;
    currency?: string;
  }): Promise<PaystackSubaccount> {
    const response = await fetch('https://api.paystack.co/subaccount', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      this.logger.error(
        `Paystack subaccount creation failed: HTTP ${response.status} for ${payload.business_name}`,
      );
      throw new Error('Failed to create Paystack subaccount');
    }

    const responseData =
      (await response.json()) as PaystackSingleResponse<PaystackSubaccount>;

    this.logger.log(
      `Paystack subaccount created: ${responseData.data.subaccount_code}`,
    );

    return responseData.data;
  }

  async updateSubaccount(
    code: string,
    payload: Partial<{
      business_name: string;
      settlement_bank: string;
      account_number: string;
      percentage_charge: number;
      description: string;
      active: boolean;
    }>,
  ): Promise<PaystackSubaccount> {
    const response = await fetch(`https://api.paystack.co/subaccount/${code}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      this.logger.error(
        `Paystack subaccount update failed: HTTP ${response.status} for ${code}`,
      );
      throw new Error('Failed to update Paystack subaccount');
    }

    const responseData =
      (await response.json()) as PaystackSingleResponse<PaystackSubaccount>;
    return responseData.data;
  }

  async listSettlements(params: {
    subaccount?: string;
    page?: number;
    perPage?: number;
  }): Promise<PaystackListResponse<PaystackSettlement>> {
    const query = new URLSearchParams();
    if (params.subaccount) query.set('subaccount', params.subaccount);
    if (params.page) query.set('page', String(params.page));
    if (params.perPage) query.set('perPage', String(params.perPage));

    const response = await fetch(
      `https://api.paystack.co/settlement?${query.toString()}`,
      {
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
      },
    );

    if (!response.ok) {
      this.logger.error(
        `Paystack settlement list failed: HTTP ${response.status}${
          params.subaccount ? ` for ${params.subaccount}` : ''
        }`,
      );
      throw new Error('Failed to fetch Paystack settlements');
    }

    return (await response.json()) as PaystackListResponse<PaystackSettlement>;
  }

  async getSubaccount(code: string): Promise<PaystackSubaccount> {
    const response = await fetch(`https://api.paystack.co/subaccount/${code}`, {
      headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
    });

    if (!response.ok) {
      this.logger.error(
        `Paystack subaccount fetch failed: HTTP ${response.status} for ${code}`,
      );
      throw new Error('Failed to fetch Paystack subaccount');
    }

    const responseData =
      (await response.json()) as PaystackSingleResponse<PaystackSubaccount>;
    return responseData.data;
  }

  verifySignature(signature: string | undefined, rawBody: Buffer): boolean {
    if (!signature) {
      this.logger.warn('Paystack webhook received without a signature header');
      return false;
    }

    const secret = process.env.PAYSTACK_SECRET_KEY as string;
    const expected = crypto
      .createHmac('sha512', secret)
      .update(rawBody)
      .digest('hex');

    const expectedBuffer = Buffer.from(expected, 'hex');
    const signatureBuffer = Buffer.from(signature, 'hex');

    if (expectedBuffer.length !== signatureBuffer.length) return false;

    return crypto.timingSafeEqual(expectedBuffer, signatureBuffer);
  }

  /**
   * Mirrors Paystack's transaction history (including failed and abandoned
   * charges) into PaystackTransaction so the admin page can show attempts that
   * never became a Payment.
   *
   * This only ever links to Payment rows the normal webhook/confirm path
   * already created — it never creates one itself. Those paths generate the
   * receipt number, cap the amount, attribute the subaccount and write the
   * audit log; a Payment minted here would have none of that.
   */
  async syncTransactions() {
    try {
      let page = 1;
      let hasMore = true;
      let syncedCount = 0;
      let truncated = false;

      while (hasMore) {
        if (page > SYNC_MAX_PAGES) {
          truncated = true;
          break;
        }

        this.logger.log(`Fetching Paystack transactions page ${page}...`);

        const response = await fetch(
          `https://api.paystack.co/transaction?perPage=${SYNC_PER_PAGE}&page=${page}`,
          {
            headers: {
              Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
            },
          },
        );

        if (!response.ok) {
          throw new Error(
            `Paystack API responded with status ${response.status}`,
          );
        }

        const responseData = (await response.json()) as {
          data: PaystackApiTransaction[];
          meta?: { pageCount: number };
        };

        const transactions = responseData.data;

        if (!transactions || transactions.length === 0) {
          hasMore = false;
          break;
        }

        for (const tx of transactions) {
          const payment = await this.prisma.payment.findUnique({
            where: { transactionId: tx.reference },
            select: { id: true },
          });

          const paidAt = tx.paid_at ? new Date(tx.paid_at) : null;

          await this.prisma.paystackTransaction.upsert({
            where: { reference: tx.reference },
            update: {
              status: tx.status,
              gatewayResponse: tx.gateway_response,
              channel: tx.channel,
              fees: tx.fees,
              paidAt,
              rawPayload: tx,
              paymentId: payment ? payment.id : null,
            },
            create: {
              paymentId: payment ? payment.id : null,
              reference: tx.reference,
              paystackTxId: tx.id.toString(),
              status: tx.status,
              gatewayResponse: tx.gateway_response,
              channel: tx.channel,
              currency: tx.currency,
              amountPaid: tx.amount,
              fees: tx.fees,
              paidAt,
              rawPayload: tx,
            },
          });

          syncedCount++;
        }

        if (responseData.meta && responseData.meta.pageCount > page) {
          page++;
        } else {
          hasMore = false;
        }
      }

      if (truncated) {
        this.logger.warn(
          `Paystack sync stopped at the ${SYNC_MAX_PAGES}-page cap after ${syncedCount} transactions — older transactions were NOT imported. Re-run to continue.`,
        );
        return {
          message: `Synced ${syncedCount} transactions, then stopped at the ${SYNC_MAX_PAGES}-page limit. Older transactions were not imported — run the sync again to continue.`,
          syncedCount,
          truncated: true,
        };
      }

      this.logger.log(
        `Paystack sync complete: ${syncedCount} transactions processed.`,
      );
      return {
        message: `Successfully synced all ${syncedCount} transactions.`,
        syncedCount,
        truncated: false,
      };
    } catch (error) {
      this.logger.error('Failed to sync Paystack transactions', error);
      throw new Error('Paystack sync failed');
    }
  }

  /**
   * Paginated, filtered transaction list for the admin page.
   *
   * rawPayload is deliberately NOT returned here: it holds Paystack's full
   * payload, including the reusable `authorization_code`, the payer's IP and
   * their whole customer record. The list only needs enough to render the
   * "payment source" column, so that is projected out and the rest dropped.
   * The single-transaction view below is where an admin can see everything.
   */
  async getTransactions(filters: {
    status?: string;
    paymentType?: string;
    search?: string;
    channel?: string;
    year?: string;
    month?: string;
    day?: string;
    page?: number;
    limit?: number;
  }) {
    const { status, paymentType, search, channel, year, month, day } = filters;
    const where: Prisma.PaystackTransactionWhereInput = {};

    const page = clampInt(filters.page, 1, 1, Number.MAX_SAFE_INTEGER);
    const limit = clampInt(filters.limit, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);

    if (status) where.status = status;
    if (channel) where.channel = channel;

    // Filter on paidAt (when Paystack settled the charge), never createdAt —
    // createdAt is stamped when the sync writes the row, so a history import
    // would date every transaction to the day it was imported.
    const paidAtRange = buildPaidAtRange(year, month, day);
    if (paidAtRange) where.paidAt = paidAtRange;

    if (paymentType) {
      where.payment = { paymentType };
    }

    if (search) {
      const searchStr = search.toLowerCase();

      where.OR = [
        {
          payment: {
            member: {
              OR: [
                { indexNumber: { contains: searchStr, mode: 'insensitive' } },
                { firstName: { contains: searchStr, mode: 'insensitive' } },
                { lastName: { contains: searchStr, mode: 'insensitive' } },
              ],
            },
          },
        },
        { reference: { contains: searchStr, mode: 'insensitive' } },
        { gatewayResponse: { contains: searchStr, mode: 'insensitive' } },
      ];
    }

    const [total, rows] = await Promise.all([
      this.prisma.paystackTransaction.count({ where }),
      this.prisma.paystackTransaction.findMany({
        where,
        orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          payment: {
            include: {
              member: {
                select: { firstName: true, lastName: true, indexNumber: true },
              },
            },
          },
        },
      }),
    ]);

    const data = rows.map(({ rawPayload, ...tx }) => ({
      ...tx,
      // Just enough for the list's "payment source" column — the masked card
      // digits or the mobile-money number, both of which the table renders.
      source: summarizePaymentSource(rawPayload),
    }));

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /**
   * Exhaustive detail for the slide-over.
   */
  async getTransactionDetails(id: string) {
    const tx = await this.prisma.paystackTransaction.findUnique({
      where: { id },
      include: {
        payment: {
          include: {
            member: true,
            paymentAccount: true,
            // Never `recordedBy: true` — User.password holds a bcrypt hash and
            // nothing in this app strips it on the way out.
            recordedBy: {
              select: { id: true, email: true, userName: true, role: true },
            },
          },
        },
      },
    });

    if (!tx) throw new NotFoundException('Transaction not found');
    return tx;
  }
}

function clampInt(
  value: number | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

// Narrows Paystack's payload to the masked identifier the list column shows.
// Everything else in `authorization`/`customer` stays server-side.
function summarizePaymentSource(rawPayload: Prisma.JsonValue): string | null {
  if (
    !rawPayload ||
    typeof rawPayload !== 'object' ||
    Array.isArray(rawPayload)
  )
    return null;

  const payload = rawPayload as Record<string, unknown>;
  const authorization = payload.authorization as
    Record<string, unknown> | undefined;
  const customer = payload.customer as Record<string, unknown> | undefined;

  if (typeof authorization?.last4 === 'string') {
    return `**** ${authorization.last4}`;
  }
  if (typeof customer?.phone === 'string') return customer.phone;
  return null;
}

// Year/month/day come off the query string, so every part has to survive
// garbage ("month=abc") without producing an Invalid Date that Prisma rejects
// with a 500.
function buildPaidAtRange(
  year?: string,
  month?: string,
  day?: string,
): { gte: Date; lte: Date } | null {
  const y = Number.parseInt(year ?? '', 10);
  if (!Number.isFinite(y)) return null;

  const m = Number.parseInt(month ?? '', 10);
  const d = Number.parseInt(day ?? '', 10);
  const hasMonth = Number.isFinite(m) && m >= 1 && m <= 12;
  const hasDay = hasMonth && Number.isFinite(d) && d >= 1 && d <= 31;

  if (hasDay) {
    return {
      gte: new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0)),
      lte: new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999)),
    };
  }
  if (hasMonth) {
    return {
      gte: new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0)),
      lte: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)),
    };
  }
  return {
    gte: new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0)),
    lte: new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999)),
  };
}
