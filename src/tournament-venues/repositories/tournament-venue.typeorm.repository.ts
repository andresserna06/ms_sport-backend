import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { Match, MatchStatus } from '../../matches/entities/match.entity';
import { Tournament } from '../../tournaments/entities/tournament.entity';
import { TournamentVenue } from '../entities/tournament-venue.entity';
import {
  type TournamentSummary,
  type TournamentVenueFilter,
  TournamentVenueRepository,
} from './tournament-venue.repository';

@Injectable()
export class TournamentVenueTypeOrmRepository
  implements TournamentVenueRepository
{
  constructor(
    @InjectRepository(TournamentVenue)
    private readonly orm: Repository<TournamentVenue>,
  ) {}

  findAll(filter: TournamentVenueFilter = {}): Promise<TournamentVenue[]> {
    return this.orm.find({
      where: {
        ...(filter.tournamentId !== undefined
          ? { tournamentId: filter.tournamentId }
          : {}),
        ...(filter.venueId !== undefined ? { venueId: filter.venueId } : {}),
      },
      relations: { tournament: true, venue: true },
      order: { id: 'ASC' },
    });
  }

  findById(id: number): Promise<TournamentVenue | null> {
    return this.orm.findOne({ where: { id } });
  }

  findDetail(id: number): Promise<TournamentVenue | null> {
    return this.orm.findOne({
      where: { id },
      relations: { tournament: true, venue: true },
    });
  }

  async findTournamentById(
    tournamentId: number,
  ): Promise<TournamentSummary | null> {
    const tournament = await this.orm.manager.findOne(Tournament, {
      where: { id: tournamentId },
      select: { id: true, name: true, active: true },
    });
    return tournament ?? null;
  }

  findByTournamentAndVenue(
    tournamentId: number,
    venueId: number,
  ): Promise<TournamentVenue | null> {
    return this.orm.findOne({ where: { tournamentId, venueId } });
  }

  existsByTournamentAndVenue(
    tournamentId: number,
    venueId: number,
  ): Promise<boolean> {
    return this.orm.exists({ where: { tournamentId, venueId } });
  }

  countMatchesInTournamentUsingVenue(
    tournamentId: number,
    venueId: number,
  ): Promise<number> {
    return this.orm.manager
      .createQueryBuilder(Match, 'match')
      .innerJoin('match.phase', 'phase')
      .where('phase.tournament_id = :tournamentId', { tournamentId })
      .andWhere('match.venue_id = :venueId', { venueId })
      .andWhere('match.status <> :cancelled', {
        cancelled: MatchStatus.CANCELLED,
      })
      .getCount();
  }

  async save(entity: TournamentVenue): Promise<TournamentVenue> {
    try {
      return await this.orm.save(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  async remove(entity: TournamentVenue): Promise<void> {
    try {
      await this.orm.remove(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }
}
