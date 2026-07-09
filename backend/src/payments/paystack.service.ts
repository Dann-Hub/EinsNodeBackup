import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import * as crypto from 'crypto';
import { PaystackInitializeResponse } from './payments.types';

@Injectable()
export class PaystackService {
  constructor(private readonly httpService: HttpService) {}

  async initialize(
    email: string,
    amount: number,
    metadata: Record<string, unknown>,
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
          amount: amount * 100,
          metadata,
        }),
      },
    );

    if (!response.ok) {
      throw new Error('Failed to initialize Paystack transaction');
    }

    const responseData = (await response.json()) as PaystackInitializeResponse;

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
    if (!signature) return false;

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
