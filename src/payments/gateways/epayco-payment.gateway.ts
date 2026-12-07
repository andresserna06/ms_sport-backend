import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentGateway } from '../ports/payment-gateway.port';
import {
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentConfirmationResult,
  VerifyPaymentConfirmationInput,
} from '../types/payment.types';
import { EpaycoSignatureService } from './epayco-signature.service';

@Injectable()
export class EpaycoPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(EpaycoPaymentGateway.name);

  constructor(
    private readonly signatureService: EpaycoSignatureService,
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

    if (!key) {
      this.logger.warn('EPAYCO_PUBLIC_KEY is missing; checkout.js cannot be opened');
    }
    if (!publicBaseUrl) {
      this.logger.warn('PUBLIC_BASE_URL is missing; ePayco confirmation webhook URL will be empty');
    }
    const keyLast4 = key.length >= 4 ? key.slice(-4) : key;
    this.logger.log(`ePayco initiatePayment ticketId=${input.ticketId} reference=${reference} amount=${amount} currency=${input.currency} test=${test} hasKey=${Boolean(key)} keyLength=${key.length} keyLast4=${keyLast4} confirmationUrlPresent=${Boolean(confirmationUrl)} confirmationNormalized=${rawBaseUrl !== publicBaseUrl} responseUrlPresent=${Boolean(responseUrl)}`);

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

  async verifyConfirmation(
    input: VerifyPaymentConfirmationInput,
  ): Promise<PaymentConfirmationResult> {
    return this.signatureService.verify(input);
  }
}
