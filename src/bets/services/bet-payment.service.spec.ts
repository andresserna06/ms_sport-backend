import { ErrorCase } from '../../exception/error-case.enum';
import { PaymentConfirmationRouter } from '../../payments/services/payment-confirmation-router.service';
import { PaymentConfirmationResult } from '../../payments/types/payment.types';
import { Bet } from '../entities/bet.entity';
import { BetSelection } from '../entities/bet-selection.enum';
import { BetStatus } from '../entities/bet-status.enum';
import { BetPaymentService } from './bet-payment.service';

describe('BetPaymentService', () => {
  let repository: { findByPaymentReference: jest.Mock; updateIf: jest.Mock };
  let matchOddsService: { acceptsBets: jest.Mock };
  let notifier: { notifyBetPlaced: jest.Mock; notifyBetSettled: jest.Mock };
  let router: PaymentConfirmationRouter;
  let service: BetPaymentService;

  const bet = (overrides: Partial<Bet> = {}): Bet =>
    Object.assign(new Bet(), {
      id: 1,
      fanId: 5,
      matchId: 20,
      fanPaymentMethodId: 3,
      selection: BetSelection.HOME_WIN,
      odds: 2,
      amount: 5000,
      status: BetStatus.AWAITING_PAYMENT,
      fanEmail: 'fan@test.com',
      paymentReference: 'BET-1-100',
      paidAt: null,
      pendingAmount: null,
      pendingFanPaymentMethodId: null,
      adjustmentReference: null,
      refundedAmount: 0,
      match: { homeTeam: { name: 'A' }, awayTeam: { name: 'B' } },
      ...overrides,
    });

  const confirmation = (
    overrides: Partial<PaymentConfirmationResult> = {},
  ): PaymentConfirmationResult => ({
    gateway: 'EPAYCO',
    reference: 'BET-1-100',
    status: 'APPROVED',
    signatureValid: true,
    amount: 5000,
    epaycoRef: '999',
    transactionId: 'tx-1',
    ...overrides,
  });

  beforeEach(() => {
    repository = {
      findByPaymentReference: jest.fn().mockResolvedValue(bet()),
      updateIf: jest.fn().mockResolvedValue(true),
    };
    matchOddsService = { acceptsBets: jest.fn().mockResolvedValue(true) };
    notifier = {
      notifyBetPlaced: jest.fn().mockResolvedValue(undefined),
      notifyBetSettled: jest.fn(),
    };
    router = new PaymentConfirmationRouter();
    service = new BetPaymentService(
      repository as never,
      matchOddsService as never,
      router,
      notifier,
    );
  });

  it('registers itself for BET- and FAKE-BET- references only', () => {
    service.onModuleInit();
    expect(router.resolve('BET-1-100')).toBe(service);
    expect(router.resolve('FAKE-BET-1-100')).toBe(service);
    expect(router.resolve('TICKET-1-100')).toBeUndefined();
  });

  it('an approved payment puts the bet in play and notifies it (C28)', async () => {
    const ack = await service.applyConfirmation(confirmation());
    expect(repository.updateIf).toHaveBeenCalledWith(
      1,
      { status: BetStatus.AWAITING_PAYMENT },
      expect.objectContaining({
        status: BetStatus.PENDING,
        paidAt: expect.any(Date),
        epaycoRefPayco: '999',
        paymentTransactionId: 'tx-1',
      }),
    );
    expect(ack).toMatchObject({ betId: 1, status: BetStatus.PENDING });
    expect(notifier.notifyBetPlaced).toHaveBeenCalledWith(
      expect.objectContaining({ betId: 1, email: 'fan@test.com' }),
    );
  });

  it('a payment approved after the match started voids the bet with refund (C10, C23)', async () => {
    matchOddsService.acceptsBets.mockResolvedValue(false);
    await service.applyConfirmation(confirmation());
    expect(repository.updateIf).toHaveBeenCalledWith(
      1,
      { status: BetStatus.AWAITING_PAYMENT },
      expect.objectContaining({ status: BetStatus.VOID, payoutAmount: 5000 }),
    );
    expect(notifier.notifyBetPlaced).not.toHaveBeenCalled();
  });

  it('a rejected payment leaves the bet PAYMENT_FAILED', async () => {
    await service.applyConfirmation(confirmation({ status: 'REJECTED' }));
    expect(repository.updateIf).toHaveBeenCalledWith(
      1,
      { status: BetStatus.AWAITING_PAYMENT },
      expect.objectContaining({ status: BetStatus.PAYMENT_FAILED }),
    );
  });

  it('a repeated confirmation does not change nor notify again', async () => {
    repository.findByPaymentReference.mockResolvedValue(
      bet({ status: BetStatus.PENDING, paidAt: new Date() }),
    );
    const ack = await service.applyConfirmation(confirmation());
    expect(repository.updateIf).not.toHaveBeenCalled();
    expect(notifier.notifyBetPlaced).not.toHaveBeenCalled();
    expect(ack.status).toBe(BetStatus.PENDING);
  });

  it('a concurrent confirmation that loses the conditional update does not notify', async () => {
    repository.updateIf.mockResolvedValue(false);
    await service.applyConfirmation(confirmation());
    expect(notifier.notifyBetPlaced).not.toHaveBeenCalled();
  });

  it('rejects a confirmed amount different from the bet amount', async () => {
    await expect(
      service.applyConfirmation(confirmation({ amount: 4000 })),
    ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
    expect(repository.updateIf).not.toHaveBeenCalled();
  });

  it('ignores an unknown reference', async () => {
    repository.findByPaymentReference.mockResolvedValue(null);
    await expect(
      service.applyConfirmation(confirmation({ reference: 'BET-9-1' })),
    ).resolves.toMatchObject({ ignored: true });
  });

  describe('raise of a paid bet', () => {
    const raised = (overrides: Partial<Bet> = {}) =>
      bet({
        status: BetStatus.PENDING,
        paidAt: new Date(),
        pendingAmount: 8000,
        pendingFanPaymentMethodId: 4,
        adjustmentReference: 'BET-1-200',
        ...overrides,
      });
    const raisePayment = (overrides: Partial<PaymentConfirmationResult> = {}) =>
      confirmation({ reference: 'BET-1-200', amount: 3000, ...overrides });

    it('an approved difference applies the new amount and card', async () => {
      repository.findByPaymentReference.mockResolvedValue(raised());
      await service.applyConfirmation(raisePayment());
      expect(repository.updateIf).toHaveBeenCalledWith(
        1,
        { status: BetStatus.PENDING, adjustmentReference: 'BET-1-200' },
        {
          amount: 8000,
          fanPaymentMethodId: 4,
          pendingAmount: null,
          pendingFanPaymentMethodId: null,
          adjustmentReference: null,
        },
      );
    });

    it('a difference paid after the match started is refunded', async () => {
      repository.findByPaymentReference.mockResolvedValue(raised());
      matchOddsService.acceptsBets.mockResolvedValue(false);
      await service.applyConfirmation(raisePayment());
      expect(repository.updateIf).toHaveBeenCalledWith(
        1,
        expect.anything(),
        expect.objectContaining({ refundedAmount: 3000, pendingAmount: null }),
      );
    });

    it('a rejected difference keeps the current amount', async () => {
      repository.findByPaymentReference.mockResolvedValue(raised());
      await service.applyConfirmation(raisePayment({ status: 'REJECTED' }));
      expect(repository.updateIf).toHaveBeenCalledWith(1, expect.anything(), {
        pendingAmount: null,
        pendingFanPaymentMethodId: null,
        adjustmentReference: null,
      });
    });

    it('checks the difference, not the whole amount', async () => {
      repository.findByPaymentReference.mockResolvedValue(raised());
      await expect(
        service.applyConfirmation(raisePayment({ amount: 8000 })),
      ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
    });
  });
});
