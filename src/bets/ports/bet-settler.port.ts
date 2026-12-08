import { SettlementResponseDto } from '../dtos/settlement-response.dto';

export const BET_SETTLER = Symbol('BET_SETTLER');

// Exported by BetsModule so other modules (matches, when a match is cancelled)
// can settle its bets without depending on the bets services.
export interface BetSettler {
  settleMatch(
    matchId: number,
    authorizationHeader?: string,
  ): Promise<SettlementResponseDto>;
}
