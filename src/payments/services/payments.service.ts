import { Injectable } from '@nestjs/common';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { TicketsService } from '../../tickets/services/tickets.service';

@Injectable()
export class PaymentsService {
  constructor(private readonly ticketsService: TicketsService) {}

  async getStatusByReference(reference: string) {
    const ticket = await this.ticketsService.findByPaymentReference(reference);
    if (!ticket) {
      throw new ApplicationException(ErrorCase.NOT_FOUND, `No existe un pago con referencia ${reference}`);
    }
    return {
      reference: ticket.paymentReference,
      ticketId: ticket.id,
      status: ticket.status,
      amount: ticket.price,
      currency: 'COP',
      gateway: ticket.paymentGateway,
      epaycoRefPayco: ticket.epaycoRefPayco,
      paymentTransactionId: ticket.paymentTransactionId,
      paymentResponseCode: ticket.paymentResponseCode,
      paymentConfirmedByEpayco: ticket.paymentConfirmedByEpayco,
      paymentConfirmedAt: ticket.paymentConfirmedAt,
      paidAt: ticket.paidAt,
    };
  }
}
