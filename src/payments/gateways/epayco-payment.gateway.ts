import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentGateway } from '../ports/payment-gateway.port';
import {
  InitiatePaymentInput,
  InitiatePaymentResult,
} from '../types/payment.types';

@Injectable()
export class EpaycoPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(EpaycoPaymentGateway.name);

  constructor(
    private readonly configService: ConfigService,
  ) {}

  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const reference = `TICKET-${input.ticketId}-${Date.now()}`;
    const rawBaseUrl = (this.configService.get<string>('PUBLIC_BASE_URL') ?? '').trim().replace(/\/+$/, '');
    const confirmationPath = '/payments/webhooks/epayco';
    const publicBaseUrl = rawBaseUrl.endsWith(confirmationPath)
      ? rawBaseUrl.slice(0, -confirmationPath.length)
      : rawBaseUrl;
    const confirmationUrl = publicBaseUrl ? `${publicBaseUrl}${confirmationPath}` : undefined;
    const responseUrl = (this.configService.get<string>('EPAYCO_RESPONSE_URL') ?? '').trim() || undefined;
    const test = (this.configService.get<string>('EPAYCO_TEST') ?? 'true').toLowerCase() === 'true';
    const amount = Number(Number(input.amount).toFixed(2));
    const key = (this.configService.get<string>('EPAYCO_PUBLIC_KEY') ?? '').trim();

    const checkout: Record<string, unknown> = {
      // ePayco standard/onpage checkout.js fields
      key,
      test,
      name: `Ticket deportivo #${input.ticketId}`,
      description: input.description,
      invoice: reference,
      currency: input.currency,
      amount,
      tax_base: 0,
      tax: 0,
      country: 'co',
      lang: 'es',
      external: 'false',
      extra1: String(input.ticketId),
      extra2: String(input.fanId),
      extra3: String(input.fanPaymentMethodId),
    };
    if (responseUrl) checkout.response = responseUrl;
    if (confirmationUrl) checkout.confirmation = confirmationUrl;

    this.logger.log(
      `Payment initiated ticketId=${input.ticketId} reference=${reference} amount=${amount} ${input.currency} test=${test} hasConfirmation=${Boolean(confirmationUrl)} hasResponse=${Boolean(responseUrl)}`,
    );

    return {
      gateway: 'EPAYCO',
      reference,
      status: 'PENDING',
      checkoutUrl: responseUrl,
      raw: {
        mode: test ? 'test' : 'production',
        checkout,
      },
    };
  }
}
