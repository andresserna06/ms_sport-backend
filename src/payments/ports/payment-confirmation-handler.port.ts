import { PaymentConfirmationResult } from '../types/payment.types';

// Lets another module (e.g. bets) process the gateway confirmations of its own
// payments without the payments module depending on it (DIP). A handler owns
// the references that start with one of its prefixes; the rest stay tickets.
export interface PaymentHandlerAck {
  received: true;
  reference: string;
  ignored?: boolean;
  betId?: number;
  status?: string;
}

export interface PaymentConfirmationHandler {
  readonly referencePrefixes: readonly string[];
  applyConfirmation(
    confirmation: PaymentConfirmationResult,
  ): Promise<PaymentHandlerAck>;
}
