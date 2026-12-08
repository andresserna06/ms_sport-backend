import { ErrorCase } from '../../exception/error-case.enum';
import { MatchStatus } from '../../matches/entities/match.entity';
import { BetSelection } from '../entities/bet-selection.enum';
import { MatchOdds } from '../entities/match-odds.entity';
import { MatchOddsMapper } from '../mappers/match-odds.mapper';
import { MatchOddsService } from './match-odds.service';

describe('MatchOddsService', () => {
  const future = () => new Date(Date.now() + 3600_000);
  const past = () => new Date(Date.now() - 3600_000);

  const match = (overrides = {}) => ({
    id: 20,
    status: MatchStatus.SCHEDULED,
    scheduledAt: future(),
    homeTeamId: 1,
    awayTeamId: 2,
    homeTeam: { id: 1, name: 'A' },
    awayTeam: { id: 2, name: 'B' },
    ...overrides,
  });

  const odds = (overrides: Partial<MatchOdds> = {}, matchOverrides = {}) =>
    Object.assign(new MatchOdds(), {
      id: 1,
      matchId: 20,
      homeWinOdds: 1.8,
      drawOdds: 3.2,
      awayWinOdds: 4.5,
      bettingOpen: true,
      updatedAt: new Date(),
      match: match(matchOverrides),
      ...overrides,
    });

  let repository: {
    findByMatchId: jest.Mock;
    findAll: jest.Mock;
    save: jest.Mock;
  };
  let matchReader: { findById: jest.Mock };
  let service: MatchOddsService;

  beforeEach(() => {
    repository = {
      findByMatchId: jest.fn().mockResolvedValue(odds()),
      findAll: jest.fn(),
      save: jest.fn(async (entity: MatchOdds) =>
        Object.assign(entity, { match: match(), updatedAt: new Date() }),
      ),
    };
    matchReader = { findById: jest.fn().mockResolvedValue(match()) };
    service = new MatchOddsService(
      repository as never,
      matchReader as never,
      new MatchOddsMapper(),
    );
  });

  it('creates the odds closed for betting and reports created (R20)', async () => {
    repository.findByMatchId.mockResolvedValue(null);
    const result = await service.setOdds(20, {
      homeWinOdds: 1.5,
      drawOdds: null,
      awayWinOdds: 2.5,
    });
    expect(result.created).toBe(true);
    expect(result.odds).toMatchObject({ bettingOpen: false, drawOdds: null });
  });

  it('rejects odds for a match that is not SCHEDULED (R20)', async () => {
    matchReader.findById.mockResolvedValue(
      match({ status: MatchStatus.IN_PROGRESS }),
    );
    await expect(
      service.setOdds(20, { homeWinOdds: 1.5, drawOdds: 3, awayWinOdds: 2.5 }),
    ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('does not open betting after the scheduled time (P4)', async () => {
    matchReader.findById.mockResolvedValue(match({ scheduledAt: past() }));
    await expect(service.open(20)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
  });

  it('answers 404 when opening a match without odds', async () => {
    repository.findByMatchId.mockResolvedValue(null);
    await expect(service.open(20)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
    });
  });

  it('returns the odds of the selection for a new bet (R5)', async () => {
    await expect(
      service.getOddsForNewBet(20, BetSelection.AWAY_WIN),
    ).resolves.toBe(4.5);
  });

  it('rejects a bet when betting is closed (C10)', async () => {
    repository.findByMatchId.mockResolvedValue(odds({ bettingOpen: false }));
    await expect(
      service.getOddsForNewBet(20, BetSelection.HOME_WIN),
    ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('rejects a bet once the scheduled time passed even if open (C10, P4)', async () => {
    matchReader.findById.mockResolvedValue(match({ scheduledAt: past() }));
    await expect(
      service.getOddsForNewBet(20, BetSelection.HOME_WIN),
    ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('rejects a draw bet when the match has no draw odds (P5)', async () => {
    repository.findByMatchId.mockResolvedValue(odds({ drawOdds: null }));
    await expect(
      service.getOddsForNewBet(20, BetSelection.DRAW),
    ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
  });

  it('lists only the matches accepting bets with open=true (C3)', async () => {
    repository.findAll.mockResolvedValue([
      odds({ matchId: 20 }),
      odds({ matchId: 21, bettingOpen: false }),
      odds({ matchId: 22 }, { status: MatchStatus.IN_PROGRESS }),
    ]);
    const result = await service.findAll(true);
    expect(result.map((item) => item.matchId)).toEqual([20]);
    expect(result[0].acceptingBets).toBe(true);
  });
});
