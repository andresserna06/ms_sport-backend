import { MatchStatus } from '../../matches/entities/match.entity';
import { BetSelection } from '../entities/bet-selection.enum';
import { BetStatus } from '../entities/bet-status.enum';

// Pure settlement rules of HU-GC-11 (R12-R15), kept apart so they are easy to test.

// amount x odds rounded to 2 decimals, half up (P6). Computed in integer cents
// to avoid floating point errors (e.g. 10.05 x 1.5).
export function calculatePayout(amount: number, odds: number): number {
  const amountCents = Math.round(amount * 100);
  const oddsHundredths = Math.round(odds * 100);
  const product = amountCents * oddsHundredths; // in 1/10000 units
  return Math.floor((product + 50) / 100) / 100;
}

// Official result of a finished match (R12).
export function resultSelection(
  homeScore: number,
  awayScore: number,
): BetSelection {
  if (homeScore > awayScore) return BetSelection.HOME_WIN;
  if (homeScore < awayScore) return BetSelection.AWAY_WIN;
  return BetSelection.DRAW;
}

export interface SettlementOutcome {
  status: BetStatus.WON | BetStatus.LOST | BetStatus.VOID;
  payoutAmount: number;
}

export interface SettleableMatch {
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
}

// Outcome of one bet for a match that can be settled (FINISHED with score, or
// CANCELLED). WON pays amount x stored odds, LOST pays 0, VOID refunds (R13-R15).
export function settleBet(
  bet: { selection: BetSelection; amount: number; odds: number },
  match: SettleableMatch,
): SettlementOutcome {
  if (match.status === MatchStatus.CANCELLED) {
    return { status: BetStatus.VOID, payoutAmount: bet.amount };
  }
  const result = resultSelection(match.homeScore!, match.awayScore!);
  return bet.selection === result
    ? {
        status: BetStatus.WON,
        payoutAmount: calculatePayout(bet.amount, bet.odds),
      }
    : { status: BetStatus.LOST, payoutAmount: 0 };
}

// A match accepts bets only while it is SCHEDULED, has both teams and its
// scheduled time has not arrived (P4: started = status or time).
export function hasMatchStarted(
  match: { status: MatchStatus; scheduledAt: Date },
  now: Date,
): boolean {
  return (
    match.status !== MatchStatus.SCHEDULED ||
    now.getTime() >= new Date(match.scheduledAt).getTime()
  );
}
