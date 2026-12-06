import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { Ticket } from '../../tickets/entities/ticket.entity';
import { SeatingZone } from '../entities/seating-zone.entity';
import { SeatingZoneFilters, SeatingZoneRepository } from './seating-zone.repository';

@Injectable()
export class SeatingZoneTypeOrmRepository implements SeatingZoneRepository {
  constructor(
    @InjectRepository(SeatingZone)
    private readonly orm: Repository<SeatingZone>,
    @InjectRepository(Ticket)
    private readonly ticketsOrm: Repository<Ticket>,
  ) {}

  findAll(filters: SeatingZoneFilters = {}): Promise<SeatingZone[]> {
    return this.orm.find({
      where: {
        ...(filters.venueId !== undefined ? { venueId: filters.venueId } : {}),
        ...(filters.active !== undefined ? { active: filters.active } : {}),
      },
      order: { id: 'ASC' },
    });
  }

  findById(id: number): Promise<SeatingZone | null> {
    return this.orm.findOne({ where: { id } });
  }

  countTickets(seatingZoneId: number): Promise<number> {
    return this.ticketsOrm.count({ where: { seatingZoneId } });
  }

  async save(entity: SeatingZone): Promise<SeatingZone> {
    try {
      return await this.orm.save(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  async remove(entity: SeatingZone): Promise<void> {
    try {
      await this.orm.remove(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }
}
