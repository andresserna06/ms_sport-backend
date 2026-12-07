import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { Ticket } from '../entities/ticket.entity';
import { TicketStatus } from '../entities/ticket-status.enum';
import { TicketFilters, TicketRepository } from './ticket.repository';

@Injectable()
export class TicketTypeOrmRepository implements TicketRepository {
  constructor(
    @InjectRepository(Ticket) private readonly orm: Repository<Ticket>,
  ) {}

  findAll(filters: TicketFilters = {}): Promise<Ticket[]> {
    return this.orm.find({
      where: {
        ...(filters.fanId !== undefined ? { fanId: filters.fanId } : {}),
        ...(filters.matchId !== undefined ? { matchId: filters.matchId } : {}),
      },
      order: { id: 'ASC' },
    });
  }

  findByFanId(fanId: number): Promise<Ticket[]> {
    return this.orm.find({ where: { fanId }, order: { id: 'ASC' } });
  }

  findByMatchId(matchId: number): Promise<Ticket[]> {
    return this.orm.find({ where: { matchId }, order: { id: 'ASC' } });
  }

  findById(id: number): Promise<Ticket | null> {
    return this.orm.findOne({ where: { id } });
  }

  findByPaymentReference(reference: string): Promise<Ticket | null> {
    return this.orm.findOne({ where: { paymentReference: reference } });
  }

  async countOccupiedByMatchAndSeatingZone(
    matchId: number,
    seatingZoneId: number,
    pendingMinutes: number,
    excludeId?: number,
  ): Promise<number> {
    const qb = this.orm
      .createQueryBuilder('ticket')
      .where('ticket.match_id = :matchId', { matchId })
      .andWhere('ticket.seating_zone_id = :seatingZoneId', { seatingZoneId })
      .andWhere(
        '(ticket.status = :paid OR (ticket.status = :pending AND ticket.purchased_at >= DATE_SUB(NOW(), INTERVAL :pendingMinutes MINUTE)))',
        { paid: TicketStatus.PAID, pending: TicketStatus.PENDING, pendingMinutes },
      );

    if (excludeId !== undefined) {
      qb.andWhere('ticket.id <> :excludeId', { excludeId });
    }

    return qb.getCount();
  }

  async save(entity: Ticket): Promise<Ticket> {
    try {
      return await this.orm.save(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  async remove(entity: Ticket): Promise<void> {
    try {
      await this.orm.remove(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }
}
