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
}
