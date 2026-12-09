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
  let paymentMethodsService: { findOne: jest.Mock };
  let paymentGateway: { initiatePayment: jest.Mock };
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
      fanEmail: user.email,
      paidAt: new Date(),
      paymentReference: 'BET-1-100',
      pendingAmount: null,
      pendingFanPaymentMethodId: null,
      adjustmentReference: null,
      refundedAmount: 0,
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
      findOne: jest.fn().mockResolvedValue({
        id: 3,
        fanId: fan.id,
        paymentMethodId: 10,
        active: true,
      }),
      findByFanId: jest.fn(),
    };
    fansService = { findByUserId: jest.fn().mockResolvedValue(fan) };
    paymentMethodsService = {
      findOne: jest.fn().mockResolvedValue({ id: 10, type: 'CARD' }),
    };
    paymentGateway = {
      initiatePayment: jest.fn().mockResolvedValue({
        gateway: 'FAKE',
        reference: 'FAKE-BET-1-200',
        status: 'PENDING',
        checkoutUrl: 'https://fake-payments.local/checkout/bet/1',
      }),
    };
    service = new BetsService(
      repository as never,
      new BetMapper(),
      matchOddsService as never,
      fanPaymentMethodsService as never,
      fansService as never,
      paymentMethodsService as never,
      paymentGateway,
    );
  });

  describe('place', () => {
    it('saves the bet AWAITING_PAYMENT with the server odds and returns the checkout (C5, C6, C11)', async () => {
      const result = await service.place(user, placeDto);

      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.fanId).toBe(fan.id);
      expect(saved.odds).toBe(2.5);
      expect(saved.status).toBe(BetStatus.AWAITING_PAYMENT);
      expect(saved.fanEmail).toBe(user.email);
      expect(paymentGateway.initiatePayment).toHaveBeenCalledWith(
        expect.objectContaining({ purpose: 'BET', betId: 1, amount: 5000 }),
      );
      const withReference: Bet = repository.save.mock.calls[1][0];
      expect(withReference.paymentReference).toBe('FAKE-BET-1-200');
      expect(result.potentialPayout).toBe(12500);
      expect(result.checkout).toMatchObject({
        reference: 'FAKE-BET-1-200',
        amount: 5000,
        checkoutUrl: 'https://fake-payments.local/checkout/bet/1',
      });
    });

    it('leaves the bet PAYMENT_FAILED when the checkout cannot start', async () => {
      paymentGateway.initiatePayment.mockResolvedValue({
        gateway: 'EPAYCO',
        reference: 'BET-1-300',
        status: 'FAILED',
      });
      await service.place(user, placeDto);
      const saved: Bet = repository.save.mock.calls[1][0];
      expect(saved.status).toBe(BetStatus.PAYMENT_FAILED);
    });

    it('rejects a payment method that is not a card, as for tickets', async () => {
      paymentMethodsService.findOne.mockResolvedValue({ id: 10, type: 'PSE' });
      await expect(service.place(user, placeDto)).rejects.toMatchObject({
        errorCase: ErrorCase.INVALID_OPERATION,
      });
      expect(repository.save).not.toHaveBeenCalled();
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
  });

  describe('retryPayment', () => {
    it('opens a new checkout for a rejected payment', async () => {
      repository.findById.mockResolvedValue(
        storedBet({ status: BetStatus.PAYMENT_FAILED, paidAt: null }),
      );
      const result = await service.retryPayment(user, 1);
      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.status).toBe(BetStatus.AWAITING_PAYMENT);
      expect(saved.paymentReference).toBe('FAKE-BET-1-200');
      expect(result.checkout?.amount).toBe(5000);
    });

    it('rejects a bet that is already paid', async () => {
      repository.findById.mockResolvedValue(storedBet());
      await expect(service.retryPayment(user, 1)).rejects.toMatchObject({
        errorCase: ErrorCase.INVALID_STATE,
      });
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
    it('raising a paid bet charges only the difference and keeps the amount until paid', async () => {
      repository.findById.mockResolvedValue(storedBet());
      const result = await service.update(user, 1, { amount: 8000 });
      expect(paymentGateway.initiatePayment).toHaveBeenCalledWith(
        expect.objectContaining({ purpose: 'BET', betId: 1, amount: 3000 }),
      );
      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.amount).toBe(5000);
      expect(saved.pendingAmount).toBe(8000);
      expect(saved.adjustmentReference).toBe('FAKE-BET-1-200');
      expect(saved.odds).toBe(2);
      expect(saved.match).toBeUndefined();
      expect(result.checkout?.amount).toBe(3000);
    });

    it('lowering a paid bet applies at once and registers the refund', async () => {
      repository.findById.mockResolvedValue(storedBet());
      await service.update(user, 1, { amount: 3000 });
      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.amount).toBe(3000);
      expect(saved.refundedAmount).toBe(2000);
      expect(paymentGateway.initiatePayment).not.toHaveBeenCalled();
    });

    it('rejects changing only the card of a paid bet', async () => {
      repository.findById.mockResolvedValue(storedBet());
      await expect(
        service.update(user, 1, { fanPaymentMethodId: 4 }),
      ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
    });

    it('a bet not paid yet gets a new checkout for the new amount', async () => {
      repository.findById.mockResolvedValue(
        storedBet({ status: BetStatus.AWAITING_PAYMENT, paidAt: null }),
      );
      const result = await service.update(user, 1, { amount: 8000 });
      expect(paymentGateway.initiatePayment).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 8000 }),
      );
      expect(result.checkout?.amount).toBe(8000);
    });

    it('a bet placed before payments existed changes as before (P7)', async () => {
      repository.findById.mockResolvedValue(storedBet({ paidAt: null }));
      await service.update(user, 1, { amount: 8000 });
      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.amount).toBe(8000);
      expect(saved.selection).toBe(BetSelection.HOME_WIN);
      expect(paymentGateway.initiatePayment).not.toHaveBeenCalled();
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
    it('cancels a paid bet while the match accepts bets and registers the refund (C15)', async () => {
      repository.findById.mockResolvedValue(storedBet());
      await service.cancel(user, 1);
      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.status).toBe(BetStatus.CANCELLED);
      expect(saved.cancelledAt).toBeInstanceOf(Date);
      expect(saved.refundedAmount).toBe(5000);
      expect(saved.payoutAmount).toBeNull();
    });

    it('cancels a bet not paid yet without refund', async () => {
      repository.findById.mockResolvedValue(
        storedBet({ status: BetStatus.AWAITING_PAYMENT, paidAt: null }),
      );
      await service.cancel(user, 1);
      const saved: Bet = repository.save.mock.calls[0][0];
      expect(saved.status).toBe(BetStatus.CANCELLED);
      expect(saved.refundedAmount).toBe(0);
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
