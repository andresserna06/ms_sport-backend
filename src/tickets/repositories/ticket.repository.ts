import { Ticket } from '../entities/ticket.entity';
import { TicketStatus } from '../entities/ticket-status.enum';

export const TICKETS_REPOSITORY = Symbol('TICKETS_REPOSITORY');

export interface TicketFilters {
  fanId?: number;
  matchId?: number;
}

export interface TicketRepository {
  findAll(filters?: TicketFilters): Promise<Ticket[]>;
  findByFanId(fanId: number): Promise<Ticket[]>;
  findByMatchId(matchId: number): Promise<Ticket[]>;
  findById(id: number): Promise<Ticket | null>;
  findByPaymentReference(reference: string): Promise<Ticket | null>;
  countOccupiedByMatchAndSeatingZone(
    matchId: number,
    seatingZoneId: number,
    pendingMinutes: number,
    excludeId?: number,
  ): Promise<number>;
  save(entity: Ticket): Promise<Ticket>;
  remove(entity: Ticket): Promise<void>;
}
