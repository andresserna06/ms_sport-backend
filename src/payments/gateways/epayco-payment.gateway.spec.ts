import { ConfigService } from '@nestjs/config';
import { EpaycoPaymentGateway } from './epayco-payment.gateway';
import { EpaycoSignatureService } from './epayco-signature.service';

describe('EpaycoPaymentGateway', () => {
  const signatureService = { verify: jest.fn() } as unknown as EpaycoSignatureService;

  const build = (values: Record<string, string>) =>
    new EpaycoPaymentGateway(signatureService, {
      get: jest.fn((key: string) => values[key]),
    } as unknown as ConfigService);

  it('builds confirmation URL from base PUBLIC_BASE_URL', async () => {
    const gateway = build({
      PUBLIC_BASE_URL: 'https://relax-flask-elective.ngrok-free.dev',
      EPAYCO_RESPONSE_URL: 'http://localhost:5500/epayco-checkout-test.html',
      EPAYCO_TEST: 'true',
      EPAYCO_PUBLIC_KEY: 'pub_test',
    });

    const result = await gateway.initiatePayment({
      ticketId: 18,
      amount: 50000,
      currency: 'COP',
      description: 'Ticket match 53 zone 13',
      fanId: 1,
      fanPaymentMethodId: 1,
      paymentMethodType: 'CARD',
    });

    expect((result.raw as any).checkout.confirmation).toBe(
      'https://relax-flask-elective.ngrok-free.dev/payments/webhooks/epayco',
    );
  });

  it('does not duplicate confirmation path when PUBLIC_BASE_URL already includes it', async () => {
    const gateway = build({
      PUBLIC_BASE_URL: 'https://relax-flask-elective.ngrok-free.dev/payments/webhooks/epayco/',
      EPAYCO_RESPONSE_URL: 'http://localhost:5500/epayco-checkout-test.html',
      EPAYCO_TEST: 'true',
      EPAYCO_PUBLIC_KEY: 'pub_test',
    });

    const result = await gateway.initiatePayment({
      ticketId: 18,
      amount: 50000,
      currency: 'COP',
      description: 'Ticket match 53 zone 13',
      fanId: 1,
      fanPaymentMethodId: 1,
      paymentMethodType: 'CARD',
    });

    expect((result.raw as any).checkout.confirmation).toBe(
      'https://relax-flask-elective.ngrok-free.dev/payments/webhooks/epayco',
    );
  });
});
