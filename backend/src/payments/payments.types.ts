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

export interface PaystackWebhookEvent {
  event: string;
  data: {
    reference: string;
    amount: number;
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
  };
}
