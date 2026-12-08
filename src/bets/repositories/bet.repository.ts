import { Bet } from '../entities/bet.entity';
import { BetStatus } from '../entities/bet-status.enum';

export const BETS_REPOSITORY = Symbol('BETS_REPOSITORY');

export interface BetFilters {
  fanId?: number;
  matchId?: number;
  status?: BetStatus;
}

export interface BetSettlement {
  status: BetStatus;
  payoutAmount: number;
  settledAt: Date;
}

// Every read loads the match (with its teams) and the payment method, which
// the responses need.
export interface BetRepository {
  // Most recent first.
  findAll(filters: BetFilters): Promise<Bet[]>;
  findById(id: number): Promise<Bet | null>;
  // Throws MissingReferenceError when a reference does not exist.
  save(entity: Bet): Promise<Bet>;
  // Settles the bet only if it is still PENDING (single UPDATE ... WHERE
  // status = 'PENDING'), so the same bet is never settled twice (C25).
  // Returns false when another settlement got there first.
  settleIfPending(id: number, settlement: BetSettlement): Promise<boolean>;
}
