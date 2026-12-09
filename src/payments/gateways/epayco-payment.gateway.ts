import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { PaymentGateway } from '../ports/payment-gateway.port';
import { InitiatePaymentInput, InitiatePaymentResult } from '../types/payment.types';

@Injectable()
export class EpaycoPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(EpaycoPaymentGateway.name);

  constructor(private readonly configService: ConfigService) {}

  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    // The reference prefix tells the webhook what is being paid (TICKET- or BET-).
    const isBet = input.purpose === 'BET';
    const itemId = isBet ? input.betId : input.ticketId;
    const reference = `${isBet ? 'BET' : 'TICKET'}-${itemId}-${Date.now()}`;
    const test = (this.configService.get<string>('EPAYCO_TEST') ?? 'true').toLowerCase() === 'true';
    const amount = Number(Number(input.amount).toFixed(2));
    const publicKey = (this.configService.get<string>('EPAYCO_PUBLIC_KEY') ?? '').trim();
    const privateKey = (this.configService.get<string>('EPAYCO_PRIVATE_KEY') ?? '').trim();
    const loginUrl = (this.configService.get<string>('EPAYCO_APIFY_LOGIN_URL') ?? 'https://apify.epayco.co/login').trim();
    const sessionUrl = (this.configService.get<string>('EPAYCO_CHECKOUT_SESSION_URL') ?? 'https://apify.epayco.co/payment/session/create').trim();
    const sessionIdPath = (this.configService.get<string>('EPAYCO_CHECKOUT_SESSION_ID_PATH') ?? 'data.sessionId').trim();

    const rawBaseUrl = (this.configService.get<string>('PUBLIC_BASE_URL') ?? '').trim().replace(/\/+$/, '');
    const confirmationPath = '/payments/webhooks/epayco';
    const publicBaseUrl = rawBaseUrl.endsWith(confirmationPath)
      ? rawBaseUrl.slice(0, -confirmationPath.length)
      : rawBaseUrl;
    const confirmationUrl = publicBaseUrl ? `${publicBaseUrl}${confirmationPath}` : undefined;
    const responseUrl = (this.configService.get<string>('EPAYCO_RESPONSE_URL') ?? '').trim() || undefined;

    try {
      const basic = Buffer.from(`${publicKey}:${privateKey}`).toString('base64');
      const login = await axios.post(
        loginUrl,
        {},
        {
          headers: { 'Content-Type': 'application/json', Authorization: `Basic ${basic}` },
          timeout: 15000,
        },
      );
      const token = login.data?.token ?? login.data?.bearer_token ?? login.data?.data?.token;
      if (!token || typeof token !== 'string') {
        throw new Error('ePayco login did not return a token');
      }

      const body: Record<string, unknown> = {
        checkout_version: '2',
        name: isBet ? `Apuesta deportiva #${itemId}` : `Ticket deportivo #${input.ticketId}`,
        description: input.description,
        invoice: reference,
        currency: input.currency,
        amount,
        taxBase: 0,
        tax: 0,
        taxIco: 0,
        country: 'CO',
        lang: 'ES',
        test,
        extras: {
          extra1: String(itemId),
          extra2: String(input.fanId),
          extra3: String(input.fanPaymentMethodId),
        },
      };
      if (responseUrl) body.response = responseUrl;
      if (confirmationUrl) body.confirmation = confirmationUrl;

      const session = await axios.post(sessionUrl, body, {
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        timeout: 15000,
      });

      const sessionId = this.readPath(session.data, sessionIdPath);
      if (!sessionId || typeof sessionId !== 'string') {
        throw new Error(`ePayco session did not return sessionId at "${sessionIdPath}"`);
      }

      const checkoutUrl = `https://msecure.epayco.co/v1/transaction/payment.html?transaction=${encodeURIComponent(sessionId)}`;
      this.logger.log(
        `Payment initiated ${isBet ? 'betId' : 'ticketId'}=${itemId} reference=${reference} amount=${amount} ${input.currency} test=${test} sessionId=${sessionId} hasConfirmation=${Boolean(confirmationUrl)} hasResponse=${Boolean(responseUrl)}`,
      );

      return {
        gateway: 'EPAYCO',
        reference,
        status: 'PENDING',
        checkoutUrl,
        raw: { mode: test ? 'test' : 'production', sessionId },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`ePayco session creation failed ${isBet ? 'betId' : 'ticketId'}=${itemId} reference=${reference}: ${message}`);
      return {
        gateway: 'EPAYCO',
        reference,
        status: 'FAILED',
        raw: { error: message },
      };
    }
  }

  private readPath(obj: unknown, path: string): unknown {
    return path.split('.').reduce<unknown>((acc, key) => {
      if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
        return (acc as Record<string, unknown>)[key];
      }
      return undefined;
    }, obj);
  }
}
