import { Inject, Injectable } from '@nestjs/common';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { Match, MatchStatus } from '../../matches/entities/match.entity';
import { hasMatchStarted } from '../domain/bet-settlement.rules';
import { MatchOddsResponseDto } from '../dtos/match-odds-response.dto';
import { SetMatchOddsDto } from '../dtos/set-match-odds.dto';
import { BetSelection } from '../entities/bet-selection.enum';
import { MatchOdds } from '../entities/match-odds.entity';
import { MatchOddsMapper } from '../mappers/match-odds.mapper';
import {
  BET_MATCH_READER,
  type BetMatchReader,
} from '../repositories/bet-match-reader.port';
import {
  MATCH_ODDS_REPOSITORY,
  type MatchOddsRepository,
} from '../repositories/match-odds.repository';

const MESSAGES: PersistenceMessages = {
  singular: 'las cuotas del partido',
  duplicate: 'El partido ya tiene cuotas definidas',
  references: { FK_match_odds_match: 'el partido' },
};

// HU-GC-11: odds per match and "enabled for betting" (C2, C3, C10, R3, R20).
@Injectable()
export class MatchOddsService {
  constructor(
    @Inject(MATCH_ODDS_REPOSITORY)
    private readonly repository: MatchOddsRepository,
    @Inject(BET_MATCH_READER) private readonly matchReader: BetMatchReader,
    private readonly mapper: MatchOddsMapper,
  ) {}

  // Creates or replaces the odds (R20). Bets already placed keep their odds.
  async setOdds(
    matchId: number,
    dto: SetMatchOddsDto,
  ): Promise<{ created: boolean; odds: MatchOddsResponseDto }> {
    const match = await this.getMatchOrFail(matchId);
    this.assertMatchAcceptsOddsChanges(match);
    const existing = await this.repository.findByMatchId(matchId);
    const entity = existing
      ? this.mapper.applyOdds(existing, dto)
      : this.mapper.toEntity(matchId, dto);
    const saved = await this.save(entity);
    return { created: !existing, odds: this.toResponse(saved) };
  }

  async open(matchId: number): Promise<MatchOddsResponseDto> {
    const match = await this.getMatchOrFail(matchId);
    this.assertMatchAcceptsOddsChanges(match);
    if (hasMatchStarted(match, new Date())) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se pueden abrir las apuestas: el partido ${matchId} ya inició`,
      );
    }
    const odds = await this.getOddsOrFail(matchId);
    odds.bettingOpen = true;
    return this.toResponse(await this.save(odds));
  }

  // Idempotent.
  async close(matchId: number): Promise<MatchOddsResponseDto> {
    await this.getMatchOrFail(matchId);
    const odds = await this.getOddsOrFail(matchId);
    if (!odds.bettingOpen) return this.toResponse(odds);
    odds.bettingOpen = false;
    return this.toResponse(await this.save(odds));
  }

  async findByMatch(matchId: number): Promise<MatchOddsResponseDto> {
    await this.getMatchOrFail(matchId);
    return this.toResponse(await this.getOddsOrFail(matchId));
  }

  // onlyOpen: matches accepting bets right now (C3).
  async findAll(onlyOpen: boolean): Promise<MatchOddsResponseDto[]> {
    const all = (await this.repository.findAll()).map((odds) =>
      this.toResponse(odds),
    );
    return onlyOpen ? all.filter((odds) => odds.acceptingBets) : all;
  }

  // Odds a new bet must copy (R3, R5). Throws when the match does not accept
  // bets or the selection has no odds.
  async getOddsForNewBet(
    matchId: number,
    selection: BetSelection,
  ): Promise<number> {
    const odds = await this.getAcceptingOddsOrFail(matchId);
    const value = this.oddsFor(odds, selection);
    if (value === null) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        `El partido ${matchId} no acepta apuestas al empate`,
      );
    }
    return value;
  }

  async assertMatchExists(matchId: number): Promise<void> {
    await this.getMatchOrFail(matchId);
  }

  // Same rule as assertAcceptingBets, without throwing.
  async acceptsBets(matchId: number): Promise<boolean> {
    const odds = await this.repository.findByMatchId(matchId);
    return !!odds && this.isAcceptingBets(odds);
  }

  // R9 / R10: a bet can be changed or cancelled only while the match accepts bets.
  async assertAcceptingBets(matchId: number, message: string): Promise<void> {
    const odds = await this.repository.findByMatchId(matchId);
    if (!odds || !this.isAcceptingBets(odds)) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, message);
    }
  }

  private async getAcceptingOddsOrFail(matchId: number): Promise<MatchOdds> {
    const match = await this.getMatchOrFail(matchId);
    if (hasMatchStarted(match, new Date())) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El partido ${matchId} ya inició`,
      );
    }
    const odds = await this.repository.findByMatchId(matchId);
    if (!odds || !this.isAcceptingBets(odds)) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `Las apuestas para el partido ${matchId} están cerradas`,
      );
    }
    return odds;
  }

  private oddsFor(odds: MatchOdds, selection: BetSelection): number | null {
    switch (selection) {
      case BetSelection.HOME_WIN:
        return odds.homeWinOdds;
      case BetSelection.AWAY_WIN:
        return odds.awayWinOdds;
      default:
        return odds.drawOdds ?? null;
    }
  }

  // R3: flag open, match SCHEDULED with both teams and before its time.
  private isAcceptingBets(odds: MatchOdds): boolean {
    const match = odds.match;
    return (
      odds.bettingOpen &&
      !!match &&
      match.homeTeamId !== null &&
      match.awayTeamId !== null &&
      !hasMatchStarted(match, new Date())
    );
  }

  private assertMatchAcceptsOddsChanges(match: Match): void {
    if (match.status !== MatchStatus.SCHEDULED) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `Solo se pueden gestionar las cuotas de un partido programado (SCHEDULED)`,
      );
    }
    if (match.homeTeamId === null || match.awayTeamId === null) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El partido ${match.id} no tiene ambos equipos asignados`,
      );
    }
  }

  private async save(entity: MatchOdds): Promise<MatchOdds> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  private toResponse(odds: MatchOdds): MatchOddsResponseDto {
    return this.mapper.toResponseDto(odds, this.isAcceptingBets(odds));
  }

  private async getMatchOrFail(matchId: number): Promise<Match> {
    const match = await this.matchReader.findById(matchId);
    if (!match) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe un partido con el id ${matchId}`,
      );
    }
    return match;
  }

  private async getOddsOrFail(matchId: number): Promise<MatchOdds> {
    const odds = await this.repository.findByMatchId(matchId);
    if (!odds) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `El partido ${matchId} no tiene cuotas definidas`,
      );
    }
    return odds;
  }
}
