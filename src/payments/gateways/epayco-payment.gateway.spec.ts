import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { EpaycoPaymentGateway } from './epayco-payment.gateway';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('EpaycoPaymentGateway', () => {
  const build = (values: Record<string, string>) =>
    new EpaycoPaymentGateway({
      get: jest.fn((key: string) => values[key]),
    } as unknown as ConfigService);

  const input = {
    ticketId: 18,
    amount: 50000,
    currency: 'COP' as const,
    description: 'Ticket match 53 zone 13',
    fanId: 1,
    fanPaymentMethodId: 2,
    paymentMethodType: 'CARD',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a v2 session and returns msecure checkoutUrl keeping reference/response/confirmation', async () => {
    mockedAxios.post
      .mockResolvedValueOnce({ data: { token: 'apify-token' } } as any)
      .mockResolvedValueOnce({ data: { success: true, data: { sessionId: 'SESSION_123' } } } as any);

    const gateway = build({
      PUBLIC_BASE_URL: 'https://relax-flask-elective.ngrok-free.dev',
      EPAYCO_RESPONSE_URL: 'https://relax-flask-elective.ngrok-free.dev/payments/response',
      EPAYCO_TEST: 'true',
      EPAYCO_PUBLIC_KEY: 'pub_test',
      EPAYCO_PRIVATE_KEY: 'priv_test',
    });

    const result = await gateway.initiatePayment(input);

    expect(result.gateway).toBe('EPAYCO');
    expect(result.status).toBe('PENDING');
    expect(result.reference).toMatch(/^TICKET-18-\d+$/);
    expect(result.checkoutUrl).toBe(
      'https://msecure.epayco.co/v1/transaction/payment.html?transaction=SESSION_123',
    );
    expect((result.raw as any).sessionId).toBe('SESSION_123');

    expect(mockedAxios.post).toHaveBeenNthCalledWith(
      1,
      'https://apify.epayco.co/login',
      {},
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Basic ${Buffer.from('pub_test:priv_test').toString('base64')}` }),
      }),
    );

    const sessionBody = (mockedAxios.post.mock.calls[1] as any)[1];
    expect(sessionBody.checkout_version).toBe('2');
    expect(sessionBody.invoice).toBe(result.reference);
    expect(sessionBody.amount).toBe(50000);
    expect(sessionBody.currency).toBe('COP');
    expect(sessionBody.test).toBe(true);
    expect(sessionBody.confirmation).toBe('https://relax-flask-elective.ngrok-free.dev/payments/webhooks/epayco');
    expect(sessionBody.response).toBe('https://relax-flask-elective.ngrok-free.dev/payments/response');
    expect((mockedAxios.post.mock.calls[1] as any)[2].headers.Authorization).toBe('Bearer apify-token');
  });

  it('does not duplicate confirmation path when PUBLIC_BASE_URL already includes it', async () => {
    mockedAxios.post
      .mockResolvedValueOnce({ data: { token: 'apify-token' } } as any)
      .mockResolvedValueOnce({ data: { data: { sessionId: 'SESSION_456' } } } as any);

    const gateway = build({
      PUBLIC_BASE_URL: 'https://relax-flask-elective.ngrok-free.dev/payments/webhooks/epayco/',
      EPAYCO_RESPONSE_URL: 'https://relax-flask-elective.ngrok-free.dev/payments/response',
      EPAYCO_TEST: 'true',
      EPAYCO_PUBLIC_KEY: 'pub_test',
      EPAYCO_PRIVATE_KEY: 'priv_test',
    });

    await gateway.initiatePayment(input);

    const sessionBody = (mockedAxios.post.mock.calls[1] as any)[1];
    expect(sessionBody.confirmation).toBe('https://relax-flask-elective.ngrok-free.dev/payments/webhooks/epayco');
  });

  it('returns FAILED when session creation errors', async () => {
    mockedAxios.post.mockRejectedValueOnce(new Error('network down'));

    const gateway = build({
      EPAYCO_PUBLIC_KEY: 'pub_test',
      EPAYCO_PRIVATE_KEY: 'priv_test',
    });

    const result = await gateway.initiatePayment(input);

    expect(result.status).toBe('FAILED');
    expect(result.gateway).toBe('EPAYCO');
    expect(result.reference).toMatch(/^TICKET-18-\d+$/);
    expect(result.checkoutUrl).toBeUndefined();
  });
});
