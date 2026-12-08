import { ErrorCase } from '../../exception/error-case.enum';
import type { AuthenticatedUser } from '../../authentication/interfaces/authenticated-user.interface';
import { MatchStatus } from '../../matches/entities/match.entity';
import { Bet } from '../entities/bet.entity';
import { BetSelection } from '../entities/bet-selection.enum';
import { BetStatus } from '../entities/bet-status.enum';
import { BetMapper } from '../mappers/bet.mapper';
import { BetsService } from './bets.service';

describe('BetsService', () => {
  const user: AuthenticatedUser = {
    id: 11,
    email: 'fan@test.com',
    name: 'Fan',
    roles: ['AFICIONADO'],
  };
  const fan = { id: 5, userId: 11, active: true };

  let repository: {
    findAll: jest.Mock;
    findById: jest.Mock;
    save: jest.Mock;
    settleIfPending: jest.Mock;
  };
  let matchOddsService: {
    getOddsForNewBet: jest.Mock;
    assertAcceptingBets: jest.Mock;
    assertMatchExists: jest.Mock;
  };
  let fanPaymentMethodsService: { findOne: jest.Mock; findByFanId: jest.Mock };
  let fansService: { findByUserId: jest.Mock };
  let notifier: { notifyBetPlaced: jest.Mock; notifyBetSettled: jest.Mock };
  let service: BetsService;

  const storedBet = (overrides: Partial<Bet> = {}): Bet =>
    Object.assign(new Bet(), {
      id: 1,
      fanId: fan.id,
      matchId: 20,
      fanPaymentMethodId: 3,
      selection: BetSelection.HOME_WIN,
      odds: 2,
      amount: 5000,
      status: BetStatus.PENDING,
      payoutAmount: null,
      placedAt: new Date(),
      updatedAt: new Date(),
      cancelledAt: null,
      settledAt: null,
      match: {
        id: 20,
        status: MatchStatus.SCHEDULED,
        scheduledAt: new Date(),
        homeTeam: { name: 'A' },
        awayTeam: { name: 'B' },
      },
      fanPaymentMethod: { alias: 'Visa', paymentMethod: { type: 'CARD' } },
      ...overrides,
    });

  const placeDto = {
    matchId: 20,
    selection: BetSelection.HOME_WIN,
    amount: 5000,
    fanPaymentMethodId: 3,
  };

  beforeEach(() => {
    repository = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      save: jest.fn(async (bet: Bet) => storedBet({ ...bet, id: 1 })),
      settleIfPending: jest.fn(),
    };
    matchOddsService = {
      getOddsForNewBet: jest.fn().mockResolvedValue(2.5),
      assertAcceptingBets: jest.fn().mockResolvedValue(undefined),
      assertMatchExists: jest.fn().mockResolvedValue(undefined),
    };
    fanPaymentMethodsService = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 3, fanId: fan.id, active: true }),
      findByFanId: jest.fn(),
    };
    fansService = { findByUserId: jest.fn().mockResolvedValue(fan) };
    notifier = {
      notifyBetPlaced: jest.fn().mockResolvedValue(undefined),
      notifyBetSettled: jest.fn(),
    };
    service = new BetsService(
      repository as never,
      new BetMapper(),
      matchOddsService as never,
      fanPaymentMethodsService as never,
      fansService as never,
      notifier,
    );
  });

  describe('place', () => {
    it('places a PENDING bet for the fan of the token with the server odds (C5, C6, C11)', async () => {
      const result = await service.place(user, placeDto);

      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.fanId).toBe(fan.id);
      expect(saved.odds).toBe(2.5);
      expect(saved.status).toBe(BetStatus.PENDING);
      expect(result.status).toBe(BetStatus.PENDING);
      expect(result.potentialPayout).toBe(12500);
      expect(notifier.notifyBetPlaced).toHaveBeenCalledWith(
        expect.objectContaining({ email: user.email, betId: 1 }),
      );
    });

    it('rejects a user without a fan profile with FORBIDDEN (C1)', async () => {
      fansService.findByUserId.mockResolvedValue(null);
      await expect(service.place(user, placeDto)).rejects.toMatchObject({
        errorCase: ErrorCase.FORBIDDEN,
      });
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects an inactive fan', async () => {
      fansService.findByUserId.mockResolvedValue({ ...fan, active: false });
      await expect(service.place(user, placeDto)).rejects.toMatchObject({
        errorCase: ErrorCase.INVALID_STATE,
      });
    });

    it('rejects a payment method of another fan (C8)', async () => {
      fanPaymentMethodsService.findOne.mockResolvedValue({
        id: 3,
        fanId: 99,
        active: true,
      });
      await expect(service.place(user, placeDto)).rejects.toMatchObject({
        errorCase: ErrorCase.INVALID_STATE,
        message: 'El método de pago no pertenece al aficionado',
      });
    });

    it('rejects an inactive payment method (R7)', async () => {
      fanPaymentMethodsService.findOne.mockResolvedValue({
        id: 3,
        fanId: fan.id,
        active: false,
      });
      await expect(service.place(user, placeDto)).rejects.toMatchObject({
        errorCase: ErrorCase.INVALID_STATE,
        message: 'El método de pago está inactivo',
      });
    });

    it('rejects an amount out of the limits (C9)', async () => {
      await expect(
        service.place(user, { ...placeDto, amount: 10 }),
      ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
    });

    it('does not save when the match does not accept bets (C10)', async () => {
      matchOddsService.getOddsForNewBet.mockRejectedValue(new Error('closed'));
      await expect(service.place(user, placeDto)).rejects.toThrow('closed');
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('still answers when the notification fails (R19)', async () => {
      notifier.notifyBetPlaced.mockRejectedValue(new Error('down'));
      await expect(service.place(user, placeDto)).resolves.toBeDefined();
    });
  });

  describe('own bets', () => {
    it('lists only the bets of the fan of the token (C12)', async () => {
      await service.findMine(user, BetStatus.WON);
      expect(repository.findAll).toHaveBeenCalledWith({
        fanId: fan.id,
        status: BetStatus.WON,
      });
    });

    it('answers 404 for a bet of another fan (R18)', async () => {
      repository.findById.mockResolvedValue(storedBet({ fanId: 99 }));
      await expect(service.findMineOne(user, 1)).rejects.toMatchObject({
        errorCase: ErrorCase.NOT_FOUND,
      });
    });
  });

  describe('update', () => {
    it('changes only the amount and the payment method (P7)', async () => {
      repository.findById.mockResolvedValue(storedBet());
      await service.update(user, 1, { amount: 8000 });
      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.amount).toBe(8000);
      expect(saved.odds).toBe(2);
      expect(saved.selection).toBe(BetSelection.HOME_WIN);
      expect(saved.match).toBeUndefined();
    });

    it('rejects changes once the match started (C14)', async () => {
      repository.findById.mockResolvedValue(storedBet());
      matchOddsService.assertAcceptingBets.mockRejectedValue(
        new Error('started'),
      );
      await expect(service.update(user, 1, { amount: 8000 })).rejects.toThrow(
        'started',
      );
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects changes to a bet that is not PENDING', async () => {
      repository.findById.mockResolvedValue(
        storedBet({ status: BetStatus.WON }),
      );
      await expect(
        service.update(user, 1, { amount: 8000 }),
      ).rejects.toMatchObject({
        errorCase: ErrorCase.INVALID_STATE,
      });
    });
  });

  describe('cancel', () => {
    it('cancels a PENDING bet while the match accepts bets (C15)', async () => {
      repository.findById.mockResolvedValue(storedBet());
      await service.cancel(user, 1);
      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.status).toBe(BetStatus.CANCELLED);
      expect(saved.cancelledAt).toBeInstanceOf(Date);
      expect(saved.payoutAmount).toBeNull();
    });

    it('rejects cancelling an already cancelled bet', async () => {
      repository.findById.mockResolvedValue(
        storedBet({ status: BetStatus.CANCELLED }),
      );
      await expect(service.cancel(user, 1)).rejects.toMatchObject({
        errorCase: ErrorCase.INVALID_STATE,
      });
    });
  });

  it('returns only the active payment methods without reference (C7)', async () => {
    fanPaymentMethodsService.findByFanId.mockResolvedValue([
      {
        id: 1,
        fanId: 5,
        paymentMethodId: 10,
        alias: 'Visa',
        reference: '4111',
        active: true,
      },
      {
        id: 2,
        fanId: 5,
        paymentMethodId: 11,
        alias: 'PSE',
        reference: '99',
        active: false,
      },
    ]);
    await expect(service.findMyPaymentMethods(user)).resolves.toEqual([
      { id: 1, alias: 'Visa', paymentMethodId: 10 },
    ]);
  });

  it('lists the bets of a match for the admin after checking it exists (C13)', async () => {
    await service.findByMatch(20);
    expect(matchOddsService.assertMatchExists).toHaveBeenCalledWith(20);
    expect(repository.findAll).toHaveBeenCalledWith({
      matchId: 20,
      status: undefined,
    });
  });
});
