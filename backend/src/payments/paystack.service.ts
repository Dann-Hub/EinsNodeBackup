import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import * as crypto from 'crypto';
import {
  PaystackInitializeResponse,
  PaystackWebhookEvent,
} from './payments.types';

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

  verifySignature(signature: string, event: PaystackWebhookEvent): boolean {
    const secret = process.env.PAYSTACK_SECRET_KEY as string;
    const hash = crypto
      .createHmac('sha512', secret)
      .update(JSON.stringify(event))
      .digest('hex');

    return hash === signature;
  }
}
