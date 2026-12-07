import { Injectable } from '@nestjs/common';
import { CreateTicketDto } from '../dtos/create-ticket.dto';
import { TicketResponseDto } from '../dtos/ticket-response.dto';
import { Ticket } from '../entities/ticket.entity';
import { TicketStatus } from '../entities/ticket-status.enum';

@Injectable()
export class TicketMapper {
  toPendingEntity(dto: CreateTicketDto, price: number): Ticket {
    const entity = new Ticket();
    entity.fanId = dto.fanId;
    entity.matchId = dto.matchId;
    entity.seatingZoneId = dto.seatingZoneId;
    entity.fanPaymentMethodId = dto.fanPaymentMethodId;
    entity.price = price;
    entity.status = TicketStatus.PENDING;
    entity.paymentGateway = null;
    entity.paymentReference = null;
    entity.paidAt = null;
    entity.paymentResponseCode = null;
    entity.epaycoRefPayco = null;
    entity.paymentTransactionId = null;
    entity.paymentConfirmedByEpayco = false;
    entity.paymentConfirmedAt = null;
    return entity;
  }

  toResponseDto(entity: Ticket): TicketResponseDto {
    return {
      id: entity.id,
      fanId: entity.fanId,
      matchId: entity.matchId,
      seatingZoneId: entity.seatingZoneId,
      fanPaymentMethodId: entity.fanPaymentMethodId ?? null,
      price: entity.price,
      status: entity.status,
      paymentGateway: entity.paymentGateway ?? null,
      paymentReference: entity.paymentReference ?? null,
      epaycoRefPayco: entity.epaycoRefPayco ?? null,
      paymentTransactionId: entity.paymentTransactionId ?? null,
      paymentResponseCode: entity.paymentResponseCode ?? null,
      paymentConfirmedByEpayco: Boolean(entity.paymentConfirmedByEpayco),
      paymentConfirmedAt: entity.paymentConfirmedAt ? entity.paymentConfirmedAt.toISOString() : null,
      paidAt: entity.paidAt ? entity.paidAt.toISOString() : null,
      purchasedAt: entity.purchasedAt.toISOString(),
    };
  }

  toResponseDtoList(entities: Ticket[]): TicketResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
