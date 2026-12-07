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

    if (!confirmation.reference) {
      this.logger.warn('ePayco webhook received without payment reference');
      return { received: true, ignored: true };
    }

    if (!this.isSignatureAccepted(confirmation)) {
      throw new ApplicationException(ErrorCase.INVALID_OPERATION, 'Firma de webhook inválida');
    }

    return this.applyConfirmation(confirmation);
  }

  async handleFakeConfirmation(reference: string, status: PaymentConfirmationResult['status']): Promise<WebhookAck> {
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

  private async applyConfirmation(confirmation: PaymentConfirmationResult): Promise<WebhookAck> {
    const ticket = await this.ticketsService.findByPaymentReference(confirmation.reference);
    if (!ticket) {
      this.logger.warn(`Payment webhook ignored: unknown reference ${confirmation.reference}`);
      return { received: true, ignored: true };
    }

    const nextStatus = this.mapStatus(confirmation.status);
    if (!nextStatus) {
      this.logger.warn(`Payment webhook ignored: unmapped status ${confirmation.status} for reference ${confirmation.reference}`);
      return { received: true, ignored: true, ticketId: ticket.id, status: ticket.status };
    }

    if (ticket.status === TicketStatus.PAID && nextStatus === TicketStatus.PAID) {
      return { received: true, ticketId: ticket.id, status: ticket.status };
    }
    if (ticket.status === TicketStatus.PAID && nextStatus !== TicketStatus.PAID) {
      this.logger.warn(`Ignoring status transition for paid ticket ${ticket.id} (${ticket.status} -> ${nextStatus})`);
      return { received: true, ignored: true, ticketId: ticket.id, status: ticket.status };
    }
    if (ticket.status === nextStatus) {
      return { received: true, ticketId: ticket.id, status: ticket.status };
    }

    const raw = (confirmation.raw ?? {}) as Record<string, unknown>;
    ticket.status = nextStatus;
    ticket.paymentGateway = confirmation.gateway;
    ticket.paymentReference = confirmation.reference;
    ticket.paymentResponseCode = String(raw['x_response'] ?? raw['x_transaction_state'] ?? confirmation.status);
    ticket.paidAt = nextStatus === TicketStatus.PAID ? (ticket.paidAt ?? new Date()) : ticket.paidAt;

    const saved = await this.ticketsService.save(ticket);
    return { received: true, ticketId: saved.id, status: saved.status };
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

  private isSignatureAccepted(confirmation: PaymentConfirmationResult): boolean {
    if (confirmation.signatureValid) return true;
    const allowUnsigned = (this.configService.get<string>('PAYMENT_WEBHOOK_ALLOW_UNSIGNED') ?? '').toLowerCase() === 'true';
    const provider = (this.configService.get<string>('PAYMENT_GATEWAY_PROVIDER') ?? 'epayco').toLowerCase();
    return allowUnsigned && provider !== 'epayco';
  }
}
