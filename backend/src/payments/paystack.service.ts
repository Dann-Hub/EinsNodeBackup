import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import * as crypto from 'crypto';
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

@Injectable()
export class PaystackService {
  private readonly logger = new Logger(PaystackService.name);

  constructor(private readonly httpService: HttpService) {}

  async initialize(
    email: string,
    amount: number,
    metadata: Record<string, unknown>,
    options?: {
      subaccount?: string;
      transactionChargePesewas?: number;
      // Dynamic multi-account split (mutually exclusive with subaccount):
      // passed through as Paystack's `split` object.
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
          // Multi-account bills: a dynamic split divides the charge across
          // several subaccounts in one go — never combined with the
          // single-subaccount fields below.
          ...(options?.split ? { split: options.split } : {}),
          // Split settlement into the bill's collection subaccount; the
          // split ratio is the subaccount's own percentage_charge.
          ...(options?.subaccount && !options?.split
            ? { subaccount: options.subaccount }
            : {}),
          // Member-bears-fees bills override the percentage split with a
          // flat integration share (the fee gross-up), so the subaccount
          // receives exactly the bill's principal. Paystack's network fee
          // stays on the integration's side (default bearer: account).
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

  /**
   * Server-side source of truth for a charge's outcome. Used by the
   * browser-callback confirmation path: the client only supplies a
   * reference; the status/amount/metadata all come from Paystack here.
   */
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

  /**
   * Payout batches, optionally scoped to one subaccount (Paystack's
   * `subaccount` filter takes the ACCT_xxx code). Returns the page plus
   * Paystack's pagination meta so callers can walk all batches.
   */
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

  /**
   * Verifies against the raw request bytes, not a re-parsed/re-serialized
   * copy of them — Paystack signs the exact bytes it sent over the wire,
   * and JSON.stringify(parsedBody) is not guaranteed to reproduce them
   * (key order, number formatting, and escaping can all drift). See
   * main.ts's `rawBody: true` option, which is what makes `rawBody` here
   * available in the first place.
   */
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

    // timingSafeEqual throws on mismatched lengths rather than returning
    // false, and an attacker-controlled signature header can be any length.
    if (expectedBuffer.length !== signatureBuffer.length) return false;

    return crypto.timingSafeEqual(expectedBuffer, signatureBuffer);
  }
}
