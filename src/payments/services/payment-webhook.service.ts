import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { TicketsService } from '../../tickets/services/tickets.service';
import { Ticket } from '../../tickets/entities/ticket.entity';
import { TicketStatus } from '../../tickets/entities/ticket-status.enum';
import { EpaycoSignatureService } from '../gateways/epayco-signature.service';
import { PaymentConfirmationResult } from '../types/payment.types';
import { PaymentHandlerAck } from '../ports/payment-confirmation-handler.port';
import { PaymentConfirmationRouter } from './payment-confirmation-router.service';

export interface WebhookAck {
  received: true;
  ticketId?: number;
  status?: TicketStatus;
  ignored?: boolean;
  reference?: string;
}

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    private readonly ticketsService: TicketsService,
    private readonly signatureService: EpaycoSignatureService,
    private readonly configService: ConfigService,
    @Optional() private readonly router?: PaymentConfirmationRouter,
  ) {}

  async handleEpaycoConfirmation(payload: Record<string, unknown>): Promise<WebhookAck | PaymentHandlerAck> {
    const provider = (this.configService.get<string>('PAYMENT_GATEWAY_PROVIDER') ?? 'epayco').toLowerCase();
    if (provider === 'fake') {
      this.logger.warn('ePayco webhook ignored because PAYMENT_GATEWAY_PROVIDER=fake');
      return { received: true, ignored: true };
    }

    const confirmation = this.signatureService.verify(payload);
    if (!confirmation.signatureValid) {
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'Firma de confirmación ePayco inválida');
    }

    const reference = confirmation.reference;
    if (!reference) {
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'La confirmación ePayco no trae referencia de factura');
    }

    return this.applyConfirmation(confirmation);
  }

  async handleFakeConfirmation(
    reference: string,
    status: PaymentConfirmationResult['status'],
  ): Promise<WebhookAck | PaymentHandlerAck> {
    const provider = (this.configService.get<string>('PAYMENT_GATEWAY_PROVIDER') ?? 'epayco').toLowerCase();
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

  private async applyConfirmation(confirmation: PaymentConfirmationResult): Promise<WebhookAck | PaymentHandlerAck> {
    const reference = confirmation.reference.trim();
    // References of other modules (e.g. BET-) go to their own handler.
    const handler = this.router?.resolve(reference);
    if (handler) {
      return handler.applyConfirmation({ ...confirmation, reference });
    }
    const ticket = await this.ticketsService.findByPaymentReference(reference);
    if (!ticket) {
      this.logger.warn(`Webhook ignored: ticket not found reference=${reference}`);
      return { received: true, ignored: true, reference };
    }

    this.assertAmountMatches(ticket.price, confirmation);

    const nextStatus = this.mapStatus(confirmation.status);
    if (!nextStatus) {
      this.logger.warn(`Webhook ignored: unmapped status reference=${reference} ticketId=${ticket.id}`);
      return { received: true, ignored: true, ticketId: ticket.id, status: ticket.status, reference };
    }

    if (ticket.status === TicketStatus.PAID) {
      if (nextStatus === TicketStatus.PAID) {
        this.logger.log(`Webhook idempotent (already PAID) reference=${reference} ticketId=${ticket.id}`);
        return { received: true, ticketId: ticket.id, status: ticket.status, reference };
      }
      this.logger.warn(`Webhook ignored: ticket already PAID reference=${reference} ticketId=${ticket.id} incoming=${nextStatus}`);
      return { received: true, ignored: true, ticketId: ticket.id, status: ticket.status, reference };
    }

    if (ticket.status === nextStatus) {
      this.logger.log(`Webhook idempotent (same status) reference=${reference} ticketId=${ticket.id} status=${ticket.status}`);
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
    this.logger.log(`Webhook applied reference=${reference} ticketId=${saved.id} status=${saved.status}`);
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
      this.logger.warn(
        `Webhook amount mismatch reference=${confirmation.reference} expected=${expected} received=${received}`,
      );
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
