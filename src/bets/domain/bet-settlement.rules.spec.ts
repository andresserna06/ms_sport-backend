import { MatchStatus } from '../../matches/entities/match.entity';
import { BetSelection } from '../entities/bet-selection.enum';
import { BetStatus } from '../entities/bet-status.enum';
import {
  calculatePayout,
  hasMatchStarted,
  resultSelection,
  settleBet,
} from './bet-settlement.rules';

describe('bet settlement rules', () => {
  const finished = (home: number, away: number) => ({
    status: MatchStatus.FINISHED,
    homeScore: home,
    awayScore: away,
  });

  it('calculates amount x odds rounded half up to 2 decimals (C21)', () => {
    expect(calculatePayout(10000, 2.5)).toBe(25000);
    expect(calculatePayout(10.05, 1.5)).toBe(15.08);
    expect(calculatePayout(0.01, 1.5)).toBe(0.02);
  });

  it('maps the official score to a selection (R12)', () => {
    expect(resultSelection(2, 1)).toBe(BetSelection.HOME_WIN);
    expect(resultSelection(0, 3)).toBe(BetSelection.AWAY_WIN);
    expect(resultSelection(1, 1)).toBe(BetSelection.DRAW);
  });

  it('settles a matching selection as WON with the stored odds (C18, C24)', () => {
    const bet = { selection: BetSelection.HOME_WIN, amount: 5000, odds: 1.8 };
    expect(settleBet(bet, finished(2, 0))).toEqual({
      status: BetStatus.WON,
      payoutAmount: 9000,
    });
  });

  it('settles a different selection as LOST paying zero (C19, C22)', () => {
    const bet = { selection: BetSelection.DRAW, amount: 5000, odds: 3.1 };
    expect(settleBet(bet, finished(2, 0))).toEqual({
      status: BetStatus.LOST,
      payoutAmount: 0,
    });
  });

  it('voids every bet of a cancelled match refunding the amount (C20, C23)', () => {
    const bet = { selection: BetSelection.AWAY_WIN, amount: 7000, odds: 4 };
    expect(
      settleBet(bet, {
        status: MatchStatus.CANCELLED,
        homeScore: null,
        awayScore: null,
      }),
    ).toEqual({ status: BetStatus.VOID, payoutAmount: 7000 });
  });

  it('considers a match started by status or by its scheduled time (P4)', () => {
    const now = new Date('2026-12-10T15:00:00Z');
    const future = new Date('2026-12-10T18:00:00Z');
    const past = new Date('2026-12-10T14:00:00Z');
    expect(
      hasMatchStarted(
        { status: MatchStatus.SCHEDULED, scheduledAt: future },
        now,
      ),
    ).toBe(false);
    expect(
      hasMatchStarted(
        { status: MatchStatus.SCHEDULED, scheduledAt: past },
        now,
      ),
    ).toBe(true);
    expect(
      hasMatchStarted(
        { status: MatchStatus.IN_PROGRESS, scheduledAt: future },
        now,
      ),
    ).toBe(true);
  });
});
