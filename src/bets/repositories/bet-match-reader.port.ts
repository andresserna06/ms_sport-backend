import { Match } from '../../matches/entities/match.entity';

export const BET_MATCH_READER = Symbol('BET_MATCH_READER');

// Read-only access to matches for the bets module (status, date, teams, score).
// Avoids depending on MatchesService, which only returns team ids.
export interface BetMatchReader {
  // Loads homeTeam and awayTeam.
  findById(matchId: number): Promise<Match | null>;
}
