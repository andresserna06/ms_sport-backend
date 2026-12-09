import { Bet } from '../entities/bet.entity';
import { BetStatus } from '../entities/bet-status.enum';

export const BETS_REPOSITORY = Symbol('BETS_REPOSITORY');

export interface BetFilters {
  fanId?: number;
  matchId?: number;
  status?: BetStatus;
}

// Only the columns that change in a conditional update.
export type BetChanges = Partial<
  Pick<
    Bet,
    | 'status'
    | 'amount'
    | 'fanPaymentMethodId'
    | 'payoutAmount'
    | 'settledAt'
    | 'paymentGateway'
    | 'epaycoRefPayco'
    | 'paymentTransactionId'
    | 'paidAt'
    | 'pendingAmount'
    | 'pendingFanPaymentMethodId'
    | 'adjustmentReference'
    | 'refundedAmount'
  >
>;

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
  // By the reference of its payment or of its pending amount adjustment.
  findByPaymentReference(reference: string): Promise<Bet | null>;
  // Throws MissingReferenceError when a reference does not exist.
  save(entity: Bet): Promise<Bet>;
  // Settles the bet only if it is still PENDING (single UPDATE ... WHERE
  // status = 'PENDING'), so the same bet is never settled twice (C25).
  // Returns false when another settlement got there first.
  settleIfPending(id: number, settlement: BetSettlement): Promise<boolean>;
  // Applies the changes only if the bet still has the expected status (and,
  // when given, the expected adjustment reference). The gateway may confirm
  // the same payment twice at once; only one confirmation wins.
  updateIf(
    id: number,
    expected: { status: BetStatus; adjustmentReference?: string },
    changes: BetChanges,
  ): Promise<boolean>;
}
