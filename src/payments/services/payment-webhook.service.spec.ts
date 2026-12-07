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
  const ticket = (status: TicketStatus, price = 50000) => ({
    id: 8,
    status,
    price,
    paymentReference: 'TICKET-8-123',
    paymentGateway: 'EPAYCO',
    paymentResponseCode: null,
    paidAt: null,
    epaycoRefPayco: null,
    paymentTransactionId: null,
    paymentConfirmedByEpayco: false,
    paymentConfirmedAt: null,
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

    const result = await service.handleFakeConfirmation('TICKET-8-123', 'APPROVED');

    expect(result).toMatchObject({ received: true, ticketId: 8, status: TicketStatus.PAID });
    expect(ticketsService.save).toHaveBeenCalledWith(expect.objectContaining({ status: TicketStatus.PAID }));
  });

  it('returns ACK and ignores unknown reference', async () => {
    ticketsService.findByPaymentReference.mockResolvedValue(null);

    const result = await service.handleFakeConfirmation('missing', 'APPROVED');

    expect(result).toEqual({ received: true, ignored: true, reference: 'missing' });
    expect(ticketsService.save).not.toHaveBeenCalled();
  });

  it('is idempotent for already paid ticket', async () => {
    ticketsService.findByPaymentReference.mockResolvedValue(ticket(TicketStatus.PAID));

    const result = await service.handleFakeConfirmation('TICKET-8-123', 'APPROVED');

    expect(result).toMatchObject({ received: true, ticketId: 8, status: TicketStatus.PAID });
    expect(ticketsService.save).not.toHaveBeenCalled();
  });

  it('rejects fake confirmation when provider is not fake', async () => {
    configService.get.mockImplementation((key: string) => (key === 'PAYMENT_GATEWAY_PROVIDER' ? 'epayco' : ''));

    await expect(service.handleFakeConfirmation('TICKET-8-123', 'APPROVED')).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
  });

  it('rejects invalid ePayco signature and does not mutate ticket', async () => {
    configService.get.mockImplementation((key: string) => (key === 'PAYMENT_GATEWAY_PROVIDER' ? 'epayco' : ''));
    signatureService.verify.mockReturnValue({ gateway: 'EPAYCO', reference: 'TICKET-8-123', invoice: 'TICKET-8-123', status: 'APPROVED', signatureValid: false, raw: {} } as PaymentConfirmationResult);

    await expect(service.handleEpaycoConfirmation({ x_id_invoice: 'TICKET-8-123', x_ref_payco: 'ref-1' })).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
    expect(ticketsService.findByPaymentReference).not.toHaveBeenCalled();
    expect(ticketsService.save).not.toHaveBeenCalled();
  });

  it('processes real ePayco confirmation, stores refs and is idempotent', async () => {
    configService.get.mockImplementation((key: string) => (key === 'PAYMENT_GATEWAY_PROVIDER' ? 'epayco' : ''));
    signatureService.verify.mockReturnValue({
      gateway: 'EPAYCO', reference: 'TICKET-8-123', invoice: 'TICKET-8-123', epaycoRef: '999', transactionId: 'trx1',
      status: 'APPROVED', signatureValid: true, amount: 50000, raw: { x_cod_response: '1', x_ref_payco: '999', x_transaction_id: 'trx1' },
    } as PaymentConfirmationResult);
    const pending = ticket(TicketStatus.PENDING);
    ticketsService.findByPaymentReference.mockResolvedValue(pending);

    const result = await service.handleEpaycoConfirmation({ x_id_invoice: 'TICKET-8-123', x_ref_payco: '999' });
    expect(result).toMatchObject({ received: true, ticketId: 8, status: TicketStatus.PAID });
    expect(ticketsService.save).toHaveBeenCalledWith(expect.objectContaining({
      status: TicketStatus.PAID,
      epaycoRefPayco: '999',
      paymentTransactionId: 'trx1',
      paymentConfirmedByEpayco: true,
      paymentResponseCode: '1',
    }));

    ticketsService.save.mockClear();
    ticketsService.findByPaymentReference.mockResolvedValue({ ...pending, status: TicketStatus.PAID, epaycoRefPayco: '999' });
    const second = await service.handleEpaycoConfirmation({ x_id_invoice: 'TICKET-8-123' });
    expect(second).toMatchObject({ received: true, ignored: undefined, status: TicketStatus.PAID });
    expect(ticketsService.save).not.toHaveBeenCalled();
  });

  it('rejects amount mismatch without mutating ticket', async () => {
    signatureService.verify.mockReturnValue({
      gateway: 'EPAYCO', reference: 'TICKET-8-123', invoice: 'TICKET-8-123', status: 'APPROVED', signatureValid: true, amount: 1, raw: { x_cod_response: '1' },
    } as PaymentConfirmationResult);
    ticketsService.findByPaymentReference.mockResolvedValue(ticket(TicketStatus.PENDING, 50000));

    await expect(service.handleEpaycoConfirmation({ x_id_invoice: 'TICKET-8-123' })).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
    expect(ticketsService.save).not.toHaveBeenCalled();
  });
});
