import { TournamentVenue } from '../entities/tournament-venue.entity';

export const TOURNAMENT_VENUES_REPOSITORY = Symbol(
  'TOURNAMENT_VENUES_REPOSITORY',
);

export interface TournamentVenueFilter {
  tournamentId?: number;
  venueId?: number;
}

export interface TournamentSummary {
  id: number;
  name: string;
  active: boolean;
}

export interface TournamentVenueRepository {
  findAll(filter?: TournamentVenueFilter): Promise<TournamentVenue[]>;
  findById(id: number): Promise<TournamentVenue | null>;
  findDetail(id: number): Promise<TournamentVenue | null>;
  findTournamentById(tournamentId: number): Promise<TournamentSummary | null>;
  findByTournamentAndVenue(
    tournamentId: number,
    venueId: number,
  ): Promise<TournamentVenue | null>;
  existsByTournamentAndVenue(
    tournamentId: number,
    venueId: number,
  ): Promise<boolean>;
  countMatchesInTournamentUsingVenue(
    tournamentId: number,
    venueId: number,
  ): Promise<number>;
  // Throws DuplicateRecordError or MissingReferenceError (see common/persistence).
  save(entity: TournamentVenue): Promise<TournamentVenue>;
  // Throws RecordInUseError when another record still references it.
  remove(entity: TournamentVenue): Promise<void>;
}
