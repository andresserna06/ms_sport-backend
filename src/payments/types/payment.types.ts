// What is being paid. TICKET (GE-04) is the default; BET is HU-GC-11.
export type PaymentPurpose = 'TICKET' | 'BET';

export interface InitiatePaymentInput {
  purpose?: PaymentPurpose;
  ticketId?: number;
  betId?: number;
  amount: number;
  currency: 'COP';
  description: string;
  fanId: number;
  fanPaymentMethodId: number;
  paymentMethodType: string;
}

export interface InitiatePaymentResult {
  gateway: 'EPAYCO' | 'FAKE';
  reference: string;
  status: 'PENDING' | 'FAILED';
  checkoutUrl?: string;
  raw?: unknown;
}

export type PaymentConfirmationStatus = 'APPROVED' | 'REJECTED' | 'FAILED' | 'PENDING' | 'UNKNOWN';

export interface VerifyPaymentConfirmationInput {
  headers: Record<string, string | string[] | undefined>;
  body: Record<string, unknown>;
  query?: Record<string, unknown>;
}

export interface PaymentConfirmationResult {
  gateway: 'EPAYCO' | 'FAKE';
  reference: string;
  invoice?: string;
  epaycoRef?: string;
  transactionId?: string;
  status: PaymentConfirmationStatus;
  signatureValid: boolean;
  amount?: number;
  amountRaw?: string;
  currency?: string;
  reason?: string;
  raw?: unknown;
}
