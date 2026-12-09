import { Injectable } from '@nestjs/common';
import { PaymentConfirmationHandler } from '../ports/payment-confirmation-handler.port';

// Handlers register themselves on start-up (see BetPaymentService).
@Injectable()
export class PaymentConfirmationRouter {
  private readonly handlers: PaymentConfirmationHandler[] = [];

  register(handler: PaymentConfirmationHandler): void {
    if (!this.handlers.includes(handler)) this.handlers.push(handler);
  }

  resolve(reference: string): PaymentConfirmationHandler | undefined {
    return this.handlers.find((handler) =>
      handler.referencePrefixes.some((prefix) => reference.startsWith(prefix)),
    );
  }
}
