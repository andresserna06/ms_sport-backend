import { TicketStatus } from '../entities/ticket-status.enum';

export class TicketResponseDto {
  id!: number;
  fanId!: number;
  matchId!: number;
  seatingZoneId!: number;
  fanPaymentMethodId!: number | null;
  price!: number;
  status!: TicketStatus;
  paymentGateway!: string | null;
  paymentReference!: string | null;
  epaycoRefPayco!: string | null;
  paymentTransactionId!: string | null;
  paymentResponseCode!: string | null;
  paymentConfirmedByEpayco!: boolean;
  paymentConfirmedAt!: string | null;
  paidAt!: string | null;
  purchasedAt!: string;
}
