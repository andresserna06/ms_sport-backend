import { Injectable } from '@nestjs/common';
import { BetResponseDto } from '../dtos/bet-response.dto';
import { Bet } from '../entities/bet.entity';
import { calculatePayout } from '../domain/bet-settlement.rules';

// Expects the bet loaded with match (teams) and fanPaymentMethod (paymentMethod),
// as the repository does.
@Injectable()
export class BetMapper {
  toResponseDto(entity: Bet): BetResponseDto {
    const match = entity.match;
    const paymentMethod = entity.fanPaymentMethod;
    return {
      id: entity.id,
      fanId: entity.fanId,
      match: {
        id: entity.matchId,
        homeTeamName: match?.homeTeam?.name ?? null,
        awayTeamName: match?.awayTeam?.name ?? null,
        scheduledAt: match?.scheduledAt,
        status: match?.status,
        homeScore: match?.homeScore ?? null,
        awayScore: match?.awayScore ?? null,
      },
      fanPaymentMethod: {
        id: entity.fanPaymentMethodId,
        alias: paymentMethod?.alias,
        type: paymentMethod?.paymentMethod?.type ?? null,
      },
      selection: entity.selection,
      odds: entity.odds,
      amount: entity.amount,
      potentialPayout: calculatePayout(entity.amount, entity.odds),
      status: entity.status,
      payoutAmount: entity.payoutAmount ?? null,
      placedAt: entity.placedAt,
      updatedAt: entity.updatedAt,
      cancelledAt: entity.cancelledAt ?? null,
      settledAt: entity.settledAt ?? null,
      paidAt: entity.paidAt ?? null,
      pendingAmount: entity.pendingAmount ?? null,
      refundedAmount: entity.refundedAmount ?? 0,
    };
  }

  toResponseDtoList(entities: Bet[]): BetResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
