import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import {
  BET_NOTIFIER,
  type BetNotifier,
} from '../../notifications/ports/bet-notifier.port';
import {
  PaymentConfirmationHandler,
  PaymentHandlerAck,
} from '../../payments/ports/payment-confirmation-handler.port';
import { PaymentConfirmationRouter } from '../../payments/services/payment-confirmation-router.service';
import { PaymentConfirmationResult } from '../../payments/types/payment.types';
import { calculatePayout } from '../domain/bet-settlement.rules';
import { Bet } from '../entities/bet.entity';
import { BetStatus } from '../entities/bet-status.enum';
import {
  BETS_REPOSITORY,
  type BetChanges,
  type BetRepository,
} from '../repositories/bet.repository';
import { MatchOddsService } from './match-odds.service';

const CLEAR_ADJUSTMENT: BetChanges = {
  pendingAmount: null,
  pendingFanPaymentMethodId: null,
  adjustmentReference: null,
};

// Applies the gateway confirmations of bet payments (references BET- and
// FAKE-BET-), routed here by the payments webhook.
@Injectable()
export class BetPaymentService
  implements PaymentConfirmationHandler, OnModuleInit
{
  readonly referencePrefixes = ['BET-', 'FAKE-BET-'] as const;
  private readonly logger = new Logger(BetPaymentService.name);

  constructor(
    @Inject(BETS_REPOSITORY) private readonly repository: BetRepository,
    private readonly matchOddsService: MatchOddsService,
    private readonly router: PaymentConfirmationRouter,
    @Inject(BET_NOTIFIER) private readonly notifier: BetNotifier,
  ) {}

  onModuleInit(): void {
    this.router.register(this);
  }

  async applyConfirmation(
    confirmation: PaymentConfirmationResult,
  ): Promise<PaymentHandlerAck> {
    const reference = confirmation.reference;
    const bet = await this.repository.findByPaymentReference(reference);
    if (!bet) {
      // e.g. a checkout replaced by a newer one (retry or another change).
      this.logger.warn(`Bet payment ignored: unknown reference=${reference}`);
      return { received: true, reference, ignored: true };
    }
    return bet.adjustmentReference === reference
      ? this.applyAdjustment(bet, confirmation)
      : this.applyBetPayment(bet, confirmation);
  }

  // Payment of the bet amount: AWAITING_PAYMENT (or PAYMENT_FAILED, the
  // checkout allows another try) -> PENDING, VOID or PAYMENT_FAILED.
  private async applyBetPayment(
    bet: Bet,
    confirmation: PaymentConfirmationResult,
  ): Promise<PaymentHandlerAck> {
    const ack = this.ack(bet, confirmation.reference);
    const payable =
      bet.status === BetStatus.AWAITING_PAYMENT ||
      bet.status === BetStatus.PAYMENT_FAILED;
    if (!payable) {
      return { ...ack, status: bet.status }; // already applied (idempotent)
    }
    this.assertAmount(bet.amount, confirmation);

    let changes: BetChanges;
    if (confirmation.status === 'APPROVED') {
      const now = new Date();
      // Paid too late (the match started or betting closed): the bet is void
      // and its amount is refunded (C10, C23).
      const accepting = await this.matchOddsService.acceptsBets(bet.matchId);
      changes = {
        ...this.gatewayFields(confirmation),
        paidAt: now,
        ...(accepting
          ? { status: BetStatus.PENDING }
          : {
              status: BetStatus.VOID,
              payoutAmount: bet.amount,
              settledAt: now,
            }),
      };
    } else if (
      confirmation.status === 'REJECTED' ||
      confirmation.status === 'FAILED'
    ) {
      changes = {
        ...this.gatewayFields(confirmation),
        status: BetStatus.PAYMENT_FAILED,
      };
    } else {
      return { ...ack, status: bet.status }; // still pending at the gateway
    }

    const applied = await this.repository.updateIf(
      bet.id,
      { status: bet.status },
      changes,
    );
    if (!applied) return { ...ack, status: bet.status };
    this.logger.log(
      `Bet payment applied betId=${bet.id} reference=${confirmation.reference} status=${changes.status}`,
    );
    if (changes.status === BetStatus.PENDING) this.notifyPlaced(bet);
    return { ...ack, status: changes.status };
  }

  // Payment of the difference when a paid bet raises its amount.
  private async applyAdjustment(
    bet: Bet,
    confirmation: PaymentConfirmationResult,
  ): Promise<PaymentHandlerAck> {
    const ack = this.ack(bet, confirmation.reference);
    const newAmount = bet.pendingAmount ?? bet.amount;
    const difference = roundMoney(newAmount - bet.amount);
    this.assertAmount(difference, confirmation);

    let changes: BetChanges;
    if (confirmation.status === 'APPROVED') {
      const stillOpen =
        bet.status === BetStatus.PENDING &&
        (await this.matchOddsService.acceptsBets(bet.matchId));
      changes = stillOpen
        ? {
            ...CLEAR_ADJUSTMENT,
            amount: newAmount,
            fanPaymentMethodId:
              bet.pendingFanPaymentMethodId ?? bet.fanPaymentMethodId,
          }
        : // Paid after the match started: the bet keeps its amount and the
          // difference is refunded.
          {
            ...CLEAR_ADJUSTMENT,
            refundedAmount: roundMoney(bet.refundedAmount + difference),
          };
    } else if (
      confirmation.status === 'REJECTED' ||
      confirmation.status === 'FAILED'
    ) {
      changes = { ...CLEAR_ADJUSTMENT }; // keeps the current amount
    } else {
      return { ...ack, status: bet.status };
    }

    const applied = await this.repository.updateIf(
      bet.id,
      { status: bet.status, adjustmentReference: confirmation.reference },
      changes,
    );
    if (applied) {
      this.logger.log(
        `Bet adjustment applied betId=${bet.id} reference=${confirmation.reference} gatewayStatus=${confirmation.status}`,
      );
    }
    return { ...ack, status: bet.status };
  }

  // The gateway must have charged exactly what was asked.
  private assertAmount(
    expected: number,
    confirmation: PaymentConfirmationResult,
  ): void {
    if (confirmation.amount === undefined) return;
    if (roundMoney(Number(confirmation.amount)) !== roundMoney(expected)) {
      this.logger.warn(
        `Bet payment amount mismatch reference=${confirmation.reference} expected=${expected} received=${confirmation.amount}`,
      );
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'El monto confirmado no coincide con el valor de la apuesta',
      );
    }
  }

  private gatewayFields(confirmation: PaymentConfirmationResult): BetChanges {
    const raw = (confirmation.raw ?? {}) as Record<string, unknown>;
    return {
      paymentGateway: confirmation.gateway,
      epaycoRefPayco:
        confirmation.epaycoRef ??
        (raw['x_ref_payco'] ? String(raw['x_ref_payco']) : null),
      paymentTransactionId:
        confirmation.transactionId ??
        (raw['x_transaction_id'] ? String(raw['x_transaction_id']) : null),
    };
  }

  private ack(bet: Bet, reference: string): PaymentHandlerAck {
    return { received: true, reference, betId: bet.id };
  }

  // C28: the bet counts as placed once it is paid. Never fails the webhook.
  private notifyPlaced(bet: Bet): void {
    if (!bet.fanEmail) return;
    void this.notifier
      .notifyBetPlaced({
        betId: bet.id,
        email: bet.fanEmail,
        matchId: bet.matchId,
        homeTeamName: bet.match?.homeTeam?.name ?? null,
        awayTeamName: bet.match?.awayTeam?.name ?? null,
        selection: bet.selection,
        amount: bet.amount,
        odds: bet.odds,
        potentialPayout: calculatePayout(bet.amount, bet.odds),
      })
      .catch((error) =>
        this.logger.warn(
          `No se pudo notificar la apuesta ${bet.id}: ${String(error)}`,
        ),
      );
  }
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
