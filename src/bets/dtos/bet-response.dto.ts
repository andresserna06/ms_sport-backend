import { MatchStatus } from '../../matches/entities/match.entity';
import { BetSelection } from '../entities/bet-selection.enum';
import { BetStatus } from '../entities/bet-status.enum';

export class BetMatchDto {
  id!: number;
  homeTeamName!: string | null;
  awayTeamName!: string | null;
  scheduledAt!: Date;
  status!: MatchStatus;
  homeScore!: number | null;
  awayScore!: number | null;
}

// The payment method reference (card/account number) is never returned.
export class BetPaymentMethodDto {
  id!: number;
  alias!: string;
  type!: string | null;
}

// Checkout of a payment started by the request (place, raise the amount or
// retry). The frontend opens checkoutUrl; the gateway confirms by webhook.
export class BetCheckoutDto {
  gateway!: 'EPAYCO' | 'FAKE';
  reference!: string;
  status!: 'PENDING' | 'FAILED';
  checkoutUrl!: string | null;
  // What this checkout charges: the bet amount or the difference of a raise.
  amount!: number;
}

export class BetResponseDto {
  id!: number;
  fanId!: number;
  match!: BetMatchDto;
  fanPaymentMethod!: BetPaymentMethodDto;
  selection!: BetSelection;
  odds!: number;
  amount!: number;
  // amount x odds: what a winning bet would pay (informative while PENDING).
  potentialPayout!: number;
  status!: BetStatus;
  payoutAmount!: number | null;
  placedAt!: Date;
  updatedAt!: Date;
  cancelledAt!: Date | null;
  settledAt!: Date | null;
  // Null while the bet amount has not been paid.
  paidAt!: Date | null;
  // New amount waiting for the payment of the difference (raise).
  pendingAmount!: number | null;
  // Registered refunds (lowered amount, cancellation after paying).
  refundedAmount!: number;
  checkout?: BetCheckoutDto;
}
