import { MatchOdds } from '../entities/match-odds.entity';

export const MATCH_ODDS_REPOSITORY = Symbol('MATCH_ODDS_REPOSITORY');

// Every read loads the match with its teams.
export interface MatchOddsRepository {
  findByMatchId(matchId: number): Promise<MatchOdds | null>;
  // Matches ordered by scheduled date (soonest first).
  findAll(): Promise<MatchOdds[]>;
  // Throws DuplicateRecordError when the match already has odds.
  save(entity: MatchOdds): Promise<MatchOdds>;
}
