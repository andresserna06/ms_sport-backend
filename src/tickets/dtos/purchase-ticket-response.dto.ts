import { TicketResponseDto } from './ticket-response.dto';

export class PurchaseTicketResponseDto {
  ticket!: TicketResponseDto;
  payment!: {
    gateway: string;
    reference: string;
    status: string;
    checkoutUrl?: string;
    raw?: unknown;
  };
}
