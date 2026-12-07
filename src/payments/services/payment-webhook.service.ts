import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { TicketStatus } from '../../tickets/entities/ticket-status.enum';
import { TicketsService } from '../../tickets/services/tickets.service';
import { EpaycoSignatureService } from '../gateways/epayco-signature.service';
import { PaymentConfirmationResult } from '../types/payment.types';

export interface WebhookAck {
  received: boolean;
  ignored?: boolean;
  ticketId?: number;
  status?: TicketStatus;
  reference?: string;
}

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    private readonly ticketsService: TicketsService,
    private readonly signatureService: EpaycoSignatureService,
    private readonly configService: ConfigService,
  ) {}

  async handleEpaycoConfirmation(body: Record<string, unknown>): Promise<WebhookAck> {
    const confirmation = this.signatureService.verify({
      body,
      headers: {},
    });

    const reference = (confirmation.invoice ?? confirmation.reference ?? '').trim();
    this.logger.log(`ePayco confirmation parsed reference=${reference || 'n/a'} signatureValid=${confirmation.signatureValid} status=${confirmation.status} amount=${confirmation.amount ?? 'n/a'} epaycoRefPresent=${Boolean(confirmation.epaycoRef)}`);
    if (!reference) {
      this.logger.warn('ePayco webhook received without x_id_invoice/reference');
      return { received: true, ignored: true };
    }

    if (!confirmation.signatureValid) {
      this.logger.warn(`ePayco webhook rejected: invalid signature for reference ${reference}`);
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'Firma de webhook inválida');
    }

    return this.applyConfirmation({ ...confirmation, reference });
  }

  async handleFakeConfirmation(reference: string, status: PaymentConfirmationResult['status']): Promise<WebhookAck> {
    const provider = (this.configService.get<string>('PAYMENT_GATEWAY_PROVIDER') ?? 'epayco').toLowerCase();
    this.logger.log(`Fake confirmation requested provider=${provider} reference=${reference} status=${status}`);
    if (provider !== 'fake') {
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'La confirmación fake solo está disponible cuando PAYMENT_GATEWAY_PROVIDER=fake');
    }
    return this.applyConfirmation({
      gateway: 'FAKE',
      reference,
      status,
      signatureValid: true,
      raw: { reference, status },
    });
  }

  private async applyConfirmation(confirmation: PaymentConfirmationResult): Promise<WebhookAck> {
    const reference = confirmation.reference.trim();
    const ticket = await this.ticketsService.findByPaymentReference(reference);
    if (!ticket) {
      this.logger.warn(`Payment webhook ignored: unknown reference ${reference}`);
      return { received: true, ignored: true, reference };
    }

    this.assertAmountMatches(ticket.price, confirmation);

    const nextStatus = this.mapStatus(confirmation.status);
    if (!nextStatus) {
      this.logger.warn(`Payment webhook ignored: unmapped status ${confirmation.status} for reference ${reference}`);
      return { received: true, ignored: true, ticketId: ticket.id, status: ticket.status, reference };
    }

    if (ticket.status === TicketStatus.PAID) {
      if (nextStatus === TicketStatus.PAID) {
        this.logger.log(`Payment webhook idempotent: ticket already PAID ticketId=${ticket.id} reference=${reference}`);
        return { received: true, ticketId: ticket.id, status: ticket.status, reference };
      }
      this.logger.warn(`Ignoring status transition for paid ticket ${ticket.id} (${ticket.status} -> ${nextStatus}) reference=${reference}`);
      return { received: true, ignored: true, ticketId: ticket.id, status: ticket.status, reference };
    }

    if (ticket.status === nextStatus) {
      this.logger.log(`Payment webhook ignored: same status ticketId=${ticket.id} status=${ticket.status} reference=${reference}`);
      return { received: true, ticketId: ticket.id, status: ticket.status, reference };
    }

    const raw = (confirmation.raw ?? {}) as Record<string, unknown>;
    const now = new Date();
    ticket.status = nextStatus;
    ticket.paymentGateway = confirmation.gateway;
    ticket.paymentReference = reference;
    ticket.paymentResponseCode = String(raw['x_cod_response'] ?? raw['x_response'] ?? raw['x_transaction_state'] ?? confirmation.status);
    ticket.epaycoRefPayco = confirmation.epaycoRef ?? (raw['x_ref_payco'] ? String(raw['x_ref_payco']) : ticket.epaycoRefPayco);
    ticket.paymentTransactionId = confirmation.transactionId ?? (raw['x_transaction_id'] ? String(raw['x_transaction_id']) : ticket.paymentTransactionId);
    if (confirmation.gateway === 'EPAYCO') {
      ticket.paymentConfirmedByEpayco = true;
      ticket.paymentConfirmedAt = ticket.paymentConfirmedAt ?? now;
    }
    if (nextStatus === TicketStatus.PAID) {
      ticket.paidAt = ticket.paidAt ?? now;
    }

    const saved = await this.ticketsService.save(ticket);
    this.logger.log(`Payment confirmation applied ticketId=${saved.id} reference=${reference} previousStatus=${ticket.status === nextStatus ? nextStatus : 'updated'} status=${saved.status} gateway=${saved.paymentGateway ?? 'n/a'} confirmedByEpayco=${saved.paymentConfirmedByEpayco}`);
    return { received: true, ticketId: saved.id, status: saved.status, reference };
  }

  private assertAmountMatches(expectedAmount: number, confirmation: PaymentConfirmationResult): void {
    if (confirmation.amount === undefined) return;
    const expected = Number(Number(expectedAmount).toFixed(2));
    const received = Number(Number(confirmation.amount).toFixed(2));
    if (Number.isNaN(expected) || Number.isNaN(received)) {
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'Monto de confirmación inválido');
    }
    if (expected !== received) {
      this.logger.warn(`ePayco webhook amount mismatch for reference ${confirmation.reference} expected=${expected} received=${received}`);
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'El monto confirmado no coincide con el valor del boleto');
    }
  }

  private mapStatus(status: PaymentConfirmationResult['status']): TicketStatus | null {
    switch (status) {
      case 'APPROVED':
        return TicketStatus.PAID;
      case 'REJECTED':
        return TicketStatus.REJECTED;
      case 'FAILED':
        return TicketStatus.FAILED;
      case 'PENDING':
        return TicketStatus.PENDING;
      default:
        return null;
    }
  }
}
