import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { TicketStatus } from '../../tickets/entities/ticket-status.enum';
import { TicketsService } from '../../tickets/services/tickets.service';
import { EpaycoSignatureService } from '../gateways/epayco-signature.service';
import { PaymentConfirmationResult } from '../types/payment.types';
import { PaymentWebhookService } from './payment-webhook.service';

describe('PaymentWebhookService', () => {
  const ticket = (status: TicketStatus) => ({
    id: 1,
    status,
    paymentReference: 'fake-ticket-1',
    paymentGateway: 'FAKE',
    paymentResponseCode: null,
    paidAt: null,
  });

  let ticketsService: { findByPaymentReference: jest.Mock; save: jest.Mock };
  let signatureService: { verify: jest.Mock };
  let configService: { get: jest.Mock };
  let service: PaymentWebhookService;

  beforeEach(() => {
    ticketsService = {
      findByPaymentReference: jest.fn(),
      save: jest.fn(async (t) => t),
    };
    signatureService = { verify: jest.fn() };
    configService = {
      get: jest.fn((key: string) => {
        const values: Record<string, string> = { PAYMENT_GATEWAY_PROVIDER: 'fake', PAYMENT_WEBHOOK_ALLOW_UNSIGNED: 'true' };
        return values[key];
      }),
    };
    service = new PaymentWebhookService(
      ticketsService as unknown as TicketsService,
      signatureService as unknown as EpaycoSignatureService,
      configService as unknown as ConfigService,
    );
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('marks ticket as paid on approved fake confirmation', async () => {
    ticketsService.findByPaymentReference.mockResolvedValue(ticket(TicketStatus.PENDING));

    const result = await service.handleFakeConfirmation('fake-ticket-1', 'APPROVED');

    expect(result).toMatchObject({ received: true, ticketId: 1, status: TicketStatus.PAID });
    expect(ticketsService.save).toHaveBeenCalledWith(expect.objectContaining({ status: TicketStatus.PAID }));
  });

  it('returns ACK and ignores unknown reference', async () => {
    ticketsService.findByPaymentReference.mockResolvedValue(null);

    const result = await service.handleFakeConfirmation('missing', 'APPROVED');

    expect(result).toEqual({ received: true, ignored: true });
    expect(ticketsService.save).not.toHaveBeenCalled();
  });

  it('is idempotent for already paid ticket', async () => {
    ticketsService.findByPaymentReference.mockResolvedValue(ticket(TicketStatus.PAID));

    const result = await service.handleFakeConfirmation('fake-ticket-1', 'APPROVED');

    expect(result).toMatchObject({ received: true, ticketId: 1, status: TicketStatus.PAID });
    expect(ticketsService.save).not.toHaveBeenCalled();
  });

  it('rejects fake confirmation when provider is not fake', async () => {
    configService.get.mockImplementation((key: string) => (key === 'PAYMENT_GATEWAY_PROVIDER' ? 'epayco' : ''));

    await expect(service.handleFakeConfirmation('fake-ticket-1', 'APPROVED')).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
  });

  it('rejects invalid ePayco signature when not allowed', async () => {
    configService.get.mockImplementation((key: string) => (key === 'PAYMENT_GATEWAY_PROVIDER' ? 'epayco' : 'false'));
    signatureService.verify.mockReturnValue({ gateway: 'EPAYCO', reference: 'ref-1', status: 'APPROVED', signatureValid: false, raw: {} } as PaymentConfirmationResult);

    await expect(service.handleEpaycoConfirmation({ x_ref_payco: 'ref-1' })).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
  });
});
