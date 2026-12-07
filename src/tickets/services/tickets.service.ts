import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { FansService } from '../../fans/services/fans.service';
import { FanPaymentMethodsService } from '../../fan-payment-methods/services/fan-payment-methods.service';
import { MatchesService } from '../../matches/matches.service';
import { PaymentMethodType } from '../../payment-methods/entities/payment-method-type.enum';
import { PaymentMethodsService } from '../../payment-methods/services/payment-methods.service';
import { SeatingZonesService } from '../../seating-zones/services/seating-zones.service';
import { PAYMENT_GATEWAY, type PaymentGateway } from '../../payments/ports/payment-gateway.port';
import { CreateTicketDto } from '../dtos/create-ticket.dto';
import { FindTicketsQueryDto } from '../dtos/find-tickets-query.dto';
import { PurchaseTicketResponseDto } from '../dtos/purchase-ticket-response.dto';
import { TicketResponseDto } from '../dtos/ticket-response.dto';
import { Ticket } from '../entities/ticket.entity';
import { TicketStatus } from '../entities/ticket-status.enum';
import { TicketMapper } from '../mappers/ticket.mapper';
import {
  TICKETS_REPOSITORY,
  type TicketRepository,
} from '../repositories/ticket.repository';

const MESSAGES: PersistenceMessages = {
  singular: 'el boleto',
  duplicate: 'Ya existe el boleto con esos datos',
  references: {
    FK_tickets_fan: 'el aficionado',
    FK_tickets_match: 'el partido',
    FK_tickets_seating_zone: 'la localidad',
    FK_tickets_fan_payment_method: 'el método de pago del aficionado',
  },
};

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    @Inject(TICKETS_REPOSITORY) private readonly repository: TicketRepository,
    @Inject(PAYMENT_GATEWAY) private readonly paymentGateway: PaymentGateway,
    private readonly mapper: TicketMapper,
    private readonly fansService: FansService,
    private readonly matchesService: MatchesService,
    private readonly seatingZonesService: SeatingZonesService,
    private readonly fanPaymentMethodsService: FanPaymentMethodsService,
    private readonly paymentMethodsService: PaymentMethodsService,
    private readonly configService: ConfigService,
  ) {}

  async create(dto: CreateTicketDto): Promise<PurchaseTicketResponseDto> {
    this.logger.log(`Purchase requested fanId=${dto.fanId} matchId=${dto.matchId} seatingZoneId=${dto.seatingZoneId} fanPaymentMethodId=${dto.fanPaymentMethodId}`);

    const fan = await this.fansService.findOne(dto.fanId);
    if (!fan.active) {
      this.logger.warn(`Purchase rejected: fan inactive fanId=${dto.fanId}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, `El aficionado ${dto.fanId} está inactivo`);
    }

    const match = await this.matchesService.findOne(dto.matchId);
    if (match.status !== 'SCHEDULED') {
      this.logger.warn(`Purchase rejected: match not scheduled matchId=${dto.matchId} status=${match.status}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, `El partido ${dto.matchId} no está disponible para la venta de entradas`);
    }
    if (!match.ticketSalesEnabled) {
      this.logger.warn(`Purchase rejected: ticket sales disabled matchId=${dto.matchId}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, `El partido ${dto.matchId} no tiene habilitada la venta de entradas`);
    }
    if (match.venueId === null) {
      this.logger.warn(`Purchase rejected: match has no venue matchId=${dto.matchId}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, `El partido ${dto.matchId} no tiene un escenario asignado`);
    }

    const seatingZone = await this.seatingZonesService.findOne(dto.seatingZoneId);
    if (!seatingZone.active) {
      this.logger.warn(`Purchase rejected: seating zone inactive seatingZoneId=${dto.seatingZoneId}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, `La localidad ${dto.seatingZoneId} está inactiva`);
    }
    if (seatingZone.venueId !== match.venueId) {
      this.logger.warn(`Purchase rejected: seating zone venue mismatch seatingZoneId=${dto.seatingZoneId} zoneVenueId=${seatingZone.venueId} matchVenueId=${match.venueId}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, `La localidad ${dto.seatingZoneId} no pertenece al escenario del partido ${dto.matchId}`);
    }

    const fanPaymentMethod = await this.fanPaymentMethodsService.findOne(dto.fanPaymentMethodId);
    if (fanPaymentMethod.fanId !== dto.fanId) {
      this.logger.warn(`Purchase rejected: fan payment method owner mismatch fanPaymentMethodId=${dto.fanPaymentMethodId} ownerId=${fanPaymentMethod.fanId} fanId=${dto.fanId}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, 'El método de pago no pertenece al aficionado que realiza la compra');
    }
    if (!fanPaymentMethod.active) {
      this.logger.warn(`Purchase rejected: fan payment method inactive fanPaymentMethodId=${dto.fanPaymentMethodId}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, `El método de pago del aficionado ${dto.fanPaymentMethodId} está inactivo`);
    }

    const paymentMethod = await this.paymentMethodsService.findOne(fanPaymentMethod.paymentMethodId);
    if (paymentMethod.type !== PaymentMethodType.CARD) {
      this.logger.warn(`Purchase rejected: unsupported payment method type=${paymentMethod.type} fanPaymentMethodId=${dto.fanPaymentMethodId}`);
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        `El método de pago ${paymentMethod.type} no está soportado para compra electrónica en este momento`,
      );
    }

    const pendingMinutes = this.getPendingMinutes();
    if (seatingZone.capacity !== null) {
      const occupied = await this.repository.countOccupiedByMatchAndSeatingZone(
        dto.matchId,
        dto.seatingZoneId,
        pendingMinutes,
      );
      this.logger.log(`Capacity check matchId=${dto.matchId} seatingZoneId=${dto.seatingZoneId} occupied=${occupied} capacity=${seatingZone.capacity} pendingMinutes=${pendingMinutes}`);
      if (occupied >= seatingZone.capacity) {
        this.logger.warn(`Purchase rejected: no capacity matchId=${dto.matchId} seatingZoneId=${dto.seatingZoneId}`);
        throw new ApplicationException(ErrorCase.INVALID_STATE, `La localidad ${dto.seatingZoneId} no tiene cupos disponibles para el partido ${dto.matchId}`);
      }
    }

    const ticket = this.mapper.toPendingEntity(dto, seatingZone.price);
    const saved = await this.save(ticket);
    this.logger.log(`Ticket created pending ticketId=${saved.id} amount=${saved.price} currency=COP`);

    const payment = await this.paymentGateway.initiatePayment({
      ticketId: saved.id,
      amount: saved.price,
      currency: 'COP',
      description: `Ticket match ${saved.matchId} zone ${saved.seatingZoneId}`,
      fanId: saved.fanId,
      fanPaymentMethodId: dto.fanPaymentMethodId,
      paymentMethodType: paymentMethod.type,
    });
    this.logger.log(`Payment initiation result ticketId=${saved.id} gateway=${payment.gateway} reference=${payment.reference} status=${payment.status} hasCheckout=${Boolean((payment.raw as any)?.checkout)} hasCheckoutKey=${Boolean((payment.raw as any)?.checkout?.key)}`);

    saved.paymentGateway = payment.gateway;
    saved.paymentReference = payment.reference;
    if (payment.status === 'FAILED') {
      saved.status = TicketStatus.FAILED;
      saved.paymentResponseCode = 'INIT_FAILED';
      this.logger.warn(`Payment initiation failed ticketId=${saved.id} reference=${payment.reference}`);
    }
    const finalTicket = await this.save(saved);
    this.logger.log(`Purchase completed ticketId=${finalTicket.id} status=${finalTicket.status} reference=${finalTicket.paymentReference ?? 'n/a'}`);

    return {
      ticket: this.mapper.toResponseDto(finalTicket),
      payment: {
        gateway: payment.gateway,
        reference: payment.reference,
        status: payment.status,
        checkoutUrl: payment.checkoutUrl,
        raw: payment.raw,
      },
    };
  }

  async findAll(filters: FindTicketsQueryDto = {}): Promise<TicketResponseDto[]> {
    if (filters.fanId !== undefined) await this.fansService.findOne(filters.fanId);
    if (filters.matchId !== undefined) await this.matchesService.findOne(filters.matchId);
    return this.mapper.toResponseDtoList(await this.repository.findAll(filters));
  }

  async findByFanId(fanId: number): Promise<TicketResponseDto[]> {
    await this.fansService.findOne(fanId);
    return this.mapper.toResponseDtoList(await this.repository.findByFanId(fanId));
  }

  async findByMatchId(matchId: number): Promise<TicketResponseDto[]> {
    await this.matchesService.findOne(matchId);
    return this.mapper.toResponseDtoList(await this.repository.findByMatchId(matchId));
  }

  async findOne(id: number): Promise<TicketResponseDto> {
    return this.mapper.toResponseDto(await this.getOrFail(id));
  }

  async remove(id: number): Promise<void> {
    const entity = await this.getOrFail(id);
    if (entity.status === TicketStatus.PAID || entity.status === TicketStatus.PENDING) {
      this.logger.warn(`Ticket delete blocked ticketId=${id} status=${entity.status}`);
      throw new ApplicationException(ErrorCase.INVALID_STATE, `No se puede eliminar el boleto ${id} porque su estado es ${entity.status}`);
    }
    try {
      await this.repository.remove(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  async findByPaymentReference(reference: string): Promise<Ticket | null> {
    return this.repository.findByPaymentReference(reference);
  }

  async save(entity: Ticket): Promise<Ticket> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  getPendingMinutes(): number {
    const value = Number(this.configService.get('TICKET_PENDING_MINUTES') ?? 15);
    return Number.isFinite(value) && value > 0 ? value : 15;
  }

  private async getOrFail(id: number): Promise<Ticket> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new ApplicationException(ErrorCase.NOT_FOUND, `No existe el boleto con id ${id}`);
    }
    return entity;
  }
}
