export interface ExcelPaymentRow {
  rowNumber: number;
  identifier: string;
  amount: number;
  type: string;
  academicYear: string;
  method: string;
  paymentChannel: string;
  reference: string | null;
}

export interface ExcelValueObject {
  text?: string | number;
  result?: string | number;
  richText?: Array<{ text: string }>;
}

/** A single row of the exported payments/debtors Excel report. */
export interface ExcelReportRow {
  receipt: string | null;
  date: string;
  name: string;
  identifier: string | null;
  academicYear: string;
  type: string | undefined;
  amount: string;
  status: string;
  method: string;
}

export interface PaystackInitializeResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

export interface PaystackBank {
  name: string;
  code: string;
  active: boolean;
  country: string;
  currency: string;
  type: string;
  [key: string]: unknown;
}

export interface PaystackResolveAccountResponse {
  status: boolean;
  message: string;
  data: {
    account_number: string;
    account_name: string;
    bank_id: number;
  };
}

export interface PaystackSubaccount {
  id: number;
  subaccount_code: string;
  business_name: string;
  description: string | null;
  settlement_bank: string;
  account_number: string;
  account_name?: string;
  percentage_charge: number;
  is_verified: boolean;
  active: boolean;
  currency: string;
  bank?: number;
  domain?: string;
  product?: string;
  integration?: number;
  settlement_schedule?: string;
  managed_by_integration?: number;
  migrate?: boolean;
  [key: string]: unknown;
}

export interface PaystackListResponse<T> {
  status: boolean;
  message: string;
  data: T[];
}

export interface PaystackSingleResponse<T> {
  status: boolean;
  message: string;
  data: T;
}

// Shared shape of a charge as Paystack reports it — both in charge.success
// webhook events and in GET /transaction/verify responses.
export interface PaystackTransactionData {
  reference: string;
  amount: number;
  // Present on verify responses ('success' | 'failed' | 'abandoned' | ...);
  // charge.success webhooks imply it.
  status?: string;
  customer?: { email?: string };
  channel?: string;
  metadata: {
    memberIdentifier: string;
    paymentType: string;
    academicYear: string;
    purpose?: string;
    userId: string;
  };
  // Include this so TS doesn't complain about other Paystack fields
  [key: string]: unknown;
}

export interface PaystackWebhookEvent {
  event: string;
  data: PaystackTransactionData;
}
