import { Inject, Injectable, Logger } from '@nestjs/common';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { Match, MatchStatus } from '../../matches/entities/match.entity';
import {
  BET_NOTIFIER,
  type BetNotifier,
} from '../../notifications/ports/bet-notifier.port';
import { settleBet } from '../domain/bet-settlement.rules';
import { SettlementResponseDto } from '../dtos/settlement-response.dto';
import { Bet } from '../entities/bet.entity';
import { BetStatus, SETTLED_BET_STATUSES } from '../entities/bet-status.enum';
import { type BetSettler } from '../ports/bet-settler.port';
import {
  BET_MATCH_READER,
  type BetMatchReader,
} from '../repositories/bet-match-reader.port';
import {
  BETS_REPOSITORY,
  type BetRepository,
} from '../repositories/bet.repository';

// HU-GC-11 settlement (C16-C26). Triggered manually by the sports admin, and
// by MatchesService when a match is cancelled (through BET_SETTLER).
@Injectable()
export class BetSettlementService implements BetSettler {
  private readonly logger = new Logger(BetSettlementService.name);

  constructor(
    @Inject(BETS_REPOSITORY) private readonly repository: BetRepository,
    @Inject(BET_MATCH_READER) private readonly matchReader: BetMatchReader,
    @Inject(BET_NOTIFIER) private readonly notifier: BetNotifier,
  ) {}

  async settleMatch(
    matchId: number,
    authorizationHeader?: string,
  ): Promise<SettlementResponseDto> {
    const match = await this.getSettleableMatchOrFail(matchId);
    const bets = await this.repository.findAll({ matchId });
    const result: SettlementResponseDto = {
      matchId,
      settled: 0,
      won: 0,
      lost: 0,
      voided: 0,
      alreadySettled: bets.filter((bet) =>
        SETTLED_BET_STATUSES.includes(bet.status),
      ).length,
    };

    const settledAt = new Date();
    for (const bet of bets.filter((b) => b.status === BetStatus.PENDING)) {
      const outcome = settleBet(bet, match);
      // Conditional update: a concurrent settlement cannot pay twice (R16).
      const updated = await this.repository.settleIfPending(bet.id, {
        ...outcome,
        settledAt,
      });
      if (!updated) {
        result.alreadySettled++;
        continue;
      }
      result.settled++;
      if (outcome.status === BetStatus.WON) result.won++;
      else if (outcome.status === BetStatus.LOST) result.lost++;
      else result.voided++;
      this.notifySettled(bet, match, outcome, authorizationHeader);
    }
    return result;
  }

  // R11: FINISHED with official score, or CANCELLED.
  private async getSettleableMatchOrFail(matchId: number): Promise<Match> {
    const match = await this.matchReader.findById(matchId);
    if (!match) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe un partido con el id ${matchId}`,
      );
    }
    if (match.status === MatchStatus.CANCELLED) return match;
    if (match.status !== MatchStatus.FINISHED) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El partido ${matchId} no ha finalizado; solo se liquidan partidos finalizados o cancelados`,
      );
    }
    if (match.homeScore === null || match.awayScore === null) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El partido ${matchId} no tiene resultado oficial`,
      );
    }
    return match;
  }

  // C28. Never blocks nor fails the settlement (R19).
  private notifySettled(
    bet: Bet,
    match: Match,
    outcome: { status: BetStatus; payoutAmount: number },
    authorizationHeader?: string,
  ): void {
    if (!bet.fan) return;
    void this.notifier
      .notifyBetSettled({
        betId: bet.id,
        fanUserId: bet.fan.userId,
        matchId: match.id,
        homeTeamName: match.homeTeam?.name ?? null,
        awayTeamName: match.awayTeam?.name ?? null,
        selection: bet.selection,
        amount: bet.amount,
        odds: bet.odds,
        status: outcome.status,
        payoutAmount: outcome.payoutAmount,
        authorizationHeader,
      })
      .catch((error) =>
        this.logger.warn(
          `No se pudo notificar la liquidación de la apuesta ${bet.id}: ${String(error)}`,
        ),
      );
  }
}
