import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository, SelectQueryBuilder } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { Match } from '../../matches/entities/match.entity';
import { SeatingZone } from '../../seating-zones/entities/seating-zone.entity';
import { TournamentVenue } from '../../tournament-venues/entities/tournament-venue.entity';
import { Venue } from '../entities/venue.entity';
import {
  type VenueDependencies,
  type VenueFilter,
  VenueRepository,
} from './venue.repository';

@Injectable()
export class VenueTypeOrmRepository implements VenueRepository {
  constructor(
    @InjectRepository(Venue) private readonly orm: Repository<Venue>,
  ) {}

  findAll(filter: VenueFilter = {}): Promise<Venue[]> {
    const query = this.detailQuery();

    if (filter.active !== undefined) {
      query.andWhere('venue.active = :active', { active: filter.active });
    }
    if (filter.name) {
      query.andWhere('venue.name LIKE :name', {
        name: `%${filter.name.replace(/[\\%_]/g, '\\$&')}%`,
      });
    }
    if (filter.city) {
      query.andWhere('venue.city LIKE :city', {
        city: `%${filter.city.replace(/[\\%_]/g, '\\$&')}%`,
      });
    }
    if (filter.parentVenueId !== undefined) {
      query.andWhere('venue.parentVenueId = :parentVenueId', {
        parentVenueId: filter.parentVenueId,
      });
    }

    return query.orderBy('venue.id', 'ASC').getMany();
  }

  findById(id: number): Promise<Venue | null> {
    return this.orm.findOne({ where: { id } });
  }

  findDetail(id: number): Promise<Venue | null> {
    return this.detailQuery().where('venue.id = :id', { id }).getOne();
  }

  findSubVenues(parentVenueId: number, active?: boolean): Promise<Venue[]> {
    const query = this.detailQuery().where(
      'venue.parentVenueId = :parentVenueId',
      { parentVenueId },
    );

    if (active !== undefined) {
      query.andWhere('venue.active = :active', { active });
    }

    return query.orderBy('venue.id', 'ASC').getMany();
  }

  existsByNameAndCity(
    name: string,
    city: string,
    parentVenueId: number | null,
    excludeId?: number,
  ): Promise<boolean> {
    return this.orm.exists({
      where: {
        name,
        city,
        parentVenueId: parentVenueId === null ? IsNull() : parentVenueId,
        ...(excludeId !== undefined ? { id: Not(excludeId) } : {}),
      },
    });
  }

  async countDependencies(id: number): Promise<VenueDependencies> {
    const manager = this.orm.manager;
    const [subVenues, activeSubVenues, tournaments, matches, seatingZones] =
      await Promise.all([
        this.orm.count({ where: { parentVenueId: id } }),
        this.orm.count({ where: { parentVenueId: id, active: true } }),
        manager.count(TournamentVenue, { where: { venueId: id } }),
        manager.count(Match, { where: { venueId: id } }),
        manager.count(SeatingZone, { where: { venueId: id } }),
      ]);

    return { subVenues, activeSubVenues, tournaments, matches, seatingZones };
  }

  async save(entity: Venue): Promise<Venue> {
    try {
      return await this.orm.save(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  async remove(entity: Venue): Promise<void> {
    try {
      await this.orm.remove(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  private detailQuery(): SelectQueryBuilder<Venue> {
    return this.orm
      .createQueryBuilder('venue')
      .leftJoinAndSelect('venue.parentVenue', 'parentVenue')
      .leftJoinAndSelect('venue.subVenues', 'subVenues');
  }
}
