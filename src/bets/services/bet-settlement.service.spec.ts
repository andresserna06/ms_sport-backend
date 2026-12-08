import { ErrorCase } from '../../exception/error-case.enum';
import { MatchStatus } from '../../matches/entities/match.entity';
import { BetSelection } from '../entities/bet-selection.enum';
import { BetStatus } from '../entities/bet-status.enum';
import { BetSettlementService } from './bet-settlement.service';

describe('BetSettlementService', () => {
  let repository: { findAll: jest.Mock; settleIfPending: jest.Mock };
  let matchReader: { findById: jest.Mock };
  let notifier: { notifyBetPlaced: jest.Mock; notifyBetSettled: jest.Mock };
  let service: BetSettlementService;

  const match = (overrides = {}) => ({
    id: 20,
    status: MatchStatus.FINISHED,
    homeScore: 2,
    awayScore: 1,
    homeTeam: { name: 'A' },
    awayTeam: { name: 'B' },
    ...overrides,
  });

  const bet = (
    id: number,
    selection: BetSelection,
    status = BetStatus.PENDING,
  ) => ({
    id,
    selection,
    status,
    amount: 1000,
    odds: 2.5,
    fan: { userId: 100 + id },
  });

  beforeEach(() => {
    repository = {
      findAll: jest.fn(),
      settleIfPending: jest.fn().mockResolvedValue(true),
    };
    matchReader = { findById: jest.fn().mockResolvedValue(match()) };
    notifier = {
      notifyBetPlaced: jest.fn(),
      notifyBetSettled: jest.fn().mockResolvedValue(undefined),
    };
    service = new BetSettlementService(
      repository as never,
      matchReader as never,
      notifier,
    );
  });

  it('settles the pending bets of a finished match with the stored odds (C17-C22, C26)', async () => {
    repository.findAll.mockResolvedValue([
      bet(1, BetSelection.HOME_WIN),
      bet(2, BetSelection.DRAW),
      bet(3, BetSelection.AWAY_WIN, BetStatus.CANCELLED),
    ]);

    const result = await service.settleMatch(20, 'Bearer admin');

    expect(result).toEqual({
      matchId: 20,
      settled: 2,
      won: 1,
      lost: 1,
      voided: 0,
      alreadySettled: 0,
    });
    expect(repository.settleIfPending).toHaveBeenCalledWith(1, {
      status: BetStatus.WON,
      payoutAmount: 2500,
      settledAt: expect.any(Date),
    });
    expect(repository.settleIfPending).toHaveBeenCalledWith(2, {
      status: BetStatus.LOST,
      payoutAmount: 0,
      settledAt: expect.any(Date),
    });
    expect(notifier.notifyBetSettled).toHaveBeenCalledTimes(2);
    expect(notifier.notifyBetSettled).toHaveBeenCalledWith(
      expect.objectContaining({
        fanUserId: 101,
        authorizationHeader: 'Bearer admin',
      }),
    );
  });

  it('voids the pending bets of a cancelled match (C20, C23)', async () => {
    matchReader.findById.mockResolvedValue(
      match({
        status: MatchStatus.CANCELLED,
        homeScore: null,
        awayScore: null,
      }),
    );
    repository.findAll.mockResolvedValue([bet(1, BetSelection.HOME_WIN)]);

    const result = await service.settleMatch(20);

    expect(result.voided).toBe(1);
    expect(repository.settleIfPending).toHaveBeenCalledWith(1, {
      status: BetStatus.VOID,
      payoutAmount: 1000,
      settledAt: expect.any(Date),
    });
  });

  it('never settles a bet twice (C25)', async () => {
    repository.findAll.mockResolvedValue([
      bet(1, BetSelection.HOME_WIN, BetStatus.WON),
      bet(2, BetSelection.HOME_WIN),
    ]);
    // Another settlement got to bet 2 first.
    repository.settleIfPending.mockResolvedValue(false);

    const result = await service.settleMatch(20);

    expect(result).toMatchObject({ settled: 0, alreadySettled: 2 });
    expect(repository.settleIfPending).toHaveBeenCalledTimes(1);
    expect(notifier.notifyBetSettled).not.toHaveBeenCalled();
  });

  it('rejects a match that has not finished (C16)', async () => {
    matchReader.findById.mockResolvedValue(
      match({ status: MatchStatus.IN_PROGRESS }),
    );
    await expect(service.settleMatch(20)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
    expect(repository.findAll).not.toHaveBeenCalled();
  });

  it('rejects a finished match without official score (C16)', async () => {
    matchReader.findById.mockResolvedValue(match({ homeScore: null }));
    await expect(service.settleMatch(20)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
  });

  it('answers 404 for an unknown match', async () => {
    matchReader.findById.mockResolvedValue(null);
    await expect(service.settleMatch(99)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
    });
  });

  it('settles even when the notification fails (R19)', async () => {
    repository.findAll.mockResolvedValue([bet(1, BetSelection.HOME_WIN)]);
    notifier.notifyBetSettled.mockRejectedValue(new Error('down'));
    await expect(service.settleMatch(20)).resolves.toMatchObject({ won: 1 });
  });
});
