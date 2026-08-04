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

// Interface for syncing transactions
// Update this interface at the top of your file
interface PaystackApiTransaction {
  [key: string]: any; // <--- Satisfies Prisma's JSON requirement for rawPayload
  id: number;
  reference: string;
  status: string;
  gateway_response: string;
  channel: string;
  currency: string;
  amount: number;
  fees: number;
  paidAt: string | null;
  metadata?: {
    [key: string]: any; // <--- Satisfies Prisma's JSON requirement for metadata
    memberId?: string;
    academicYear?: string;
    paymentType?: string;
  };
}

@Injectable()
export class PaystackService {
  private readonly logger = new Logger(PaystackService.name);

  constructor(private readonly httpService: HttpService) {}

  // =========================================================================
  // ORIGINAL METHODS (Untouched)
  // =========================================================================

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

  // =========================================================================
  // NEW METHODS (For the Admin Transaction Page)
  // =========================================================================

  /**
   * Fetches ALL transactions from Paystack (including abandoned) across all pages.
   */
  async syncTransactions(prisma: PrismaService) {
    try {
      let page = 1;
      let hasMore = true;
      let syncedCount = 0;

      // Loop through all pages until Paystack says we are done
      while (hasMore) {
        this.logger.log(`Fetching Paystack transactions page ${page}...`);

        const response = await fetch(
          `https://api.paystack.co/transaction?perPage=50&page=${page}`,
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

        // 1. Strictly type the API response to fix unsafe `.data` and `.meta` access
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
          const amountInGHS = tx.amount / 100;

          let payment = await prisma.payment.findUnique({
            where: { transactionId: tx.reference },
          });

          if (!payment && tx.metadata?.memberId) {
            payment = await prisma.payment.create({
              data: {
                memberId: tx.metadata.memberId,
                amount: amountInGHS,
                academicYear: tx.metadata.academicYear || 'Unknown',
                paymentType: tx.metadata.paymentType || 'Unknown',
                paymentMethod: 'PAYSTACK',
                paymentStatus: tx.status === 'success' ? 'SUCCESS' : 'FAILED',
                paymentChannel: tx.channel,
                transactionId: tx.reference,
                transactionReference: tx.reference,
                metadata: tx.metadata, // <--- No assertions needed!
              },
            });
          }

          await prisma.paystackTransaction.upsert({
            where: { reference: tx.reference },
            update: {
              status: tx.status,
              gatewayResponse: tx.gateway_response,
              channel: tx.channel,
              fees: tx.fees,
              paidAt: tx.paidAt ? new Date(tx.paidAt) : null,
              rawPayload: tx, // <--- No assertions needed!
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
              paidAt: tx.paidAt ? new Date(tx.paidAt) : null,
              rawPayload: tx, // <--- No assertions needed!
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

      this.logger.log(
        `Paystack sync complete: ${syncedCount} transactions processed.`,
      );
      return {
        message: `Successfully synced all ${syncedCount} transactions.`,
      };
    } catch (error) {
      this.logger.error('Failed to sync Paystack transactions', error);
      throw new Error('Paystack sync failed');
    }
  }

  /**
   * Fetch transactions with filters for frontend
   */
  async getTransactions(
    prisma: PrismaService,
    filters: {
      status?: string;
      paymentType?: string;
      search?: string;
      channel?: string;
      year?: string;
      month?: string;
      day?: string;
    },
  ) {
    const { status, paymentType, search, channel, year, month, day } = filters;
    const where: Prisma.PaystackTransactionWhereInput = {};

    if (status) where.status = status;
    if (channel) where.channel = channel;

    // Fix: Proper Date filtering bounds
    if (year) {
      const y = parseInt(year, 10);
      let startDate: Date;
      let endDate: Date;

      if (month && day) {
        // Specific Day
        const m = parseInt(month, 10) - 1;
        const d = parseInt(day, 10);
        startDate = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
        endDate = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));
      } else if (month) {
        // Specific Month
        const m = parseInt(month, 10) - 1;
        startDate = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
        endDate = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999)); // Last day of month
      } else {
        // Entire Year
        startDate = new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0));
        endDate = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
      }

      where.createdAt = {
        gte: startDate,
        lte: endDate,
      };
    }

    if (paymentType || search) {
      // Setup the base relation filter
      where.payment = {
        ...(paymentType && { paymentType }),
      };

      if (search) {
        const searchStr = search.toLowerCase();

        where.OR = [
          // 1. Search Member Fields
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
          // 2. Search Paystack Reference
          { reference: { contains: searchStr, mode: 'insensitive' } },
          // 3. Search deeply inside the raw JSON payload natively in Prisma (PostgreSQL CASTs to text)
          {
            rawPayload: {
              string_contains: searchStr,
            },
          },
        ];
      }
    }

    return prisma.paystackTransaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        payment: {
          include: {
            member: {
              select: { firstName: true, lastName: true, indexNumber: true },
            },
          },
        },
      },
    });
  }

  /**
   * Get exhaustive details for slide-over
   */
  async getTransactionDetails(prisma: PrismaService, id: string) {
    const tx = await prisma.paystackTransaction.findUnique({
      where: { id },
      include: {
        payment: {
          include: {
            member: true,
            paymentAccount: true,
            recordedBy: true, // SAFEST FALLBACK: Returns the full user instead of guessing properties
          },
        },
      },
    });

    if (!tx) throw new NotFoundException('Transaction not found');
    return tx;
  }
}
