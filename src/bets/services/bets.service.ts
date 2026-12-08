import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import type { AuthenticatedUser } from '../../authentication/interfaces/authenticated-user.interface';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { FanResponseDto } from '../../fans/dtos/fan-response.dto';
import { FansService } from '../../fans/services/fans.service';
import { FanPaymentMethodsService } from '../../fan-payment-methods/services/fan-payment-methods.service';
import {
  BET_NOTIFIER,
  type BetNotifier,
} from '../../notifications/ports/bet-notifier.port';
import { BetResponseDto } from '../dtos/bet-response.dto';
import { ListBetsQueryDto } from '../dtos/list-bets-query.dto';
import { PlaceBetDto } from '../dtos/place-bet.dto';
import { MyPaymentMethodResponseDto } from '../dtos/settlement-response.dto';
import { UpdateBetDto } from '../dtos/update-bet.dto';
import { Bet } from '../entities/bet.entity';
import { BetStatus } from '../entities/bet-status.enum';
import { BetMapper } from '../mappers/bet.mapper';
import {
  BETS_REPOSITORY,
  type BetRepository,
} from '../repositories/bet.repository';
import { MatchOddsService } from './match-odds.service';

const MESSAGES: PersistenceMessages = {
  singular: 'la apuesta',
  duplicate: 'Ya existe la apuesta con esos datos',
  references: {
    FK_bets_fan: 'el aficionado',
    FK_bets_match: 'el partido',
    FK_bets_fan_payment_method: 'el método de pago del aficionado',
  },
};

// Default limits of the bet amount (P6); configurable by environment.
const DEFAULT_MIN_AMOUNT = 1000;
const DEFAULT_MAX_AMOUNT = 1000000;

// HU-GC-11. The fan is always the user of the token (never a fanId from the
// body): C1, C6, C8, R18.
@Injectable()
export class BetsService {
  private readonly logger = new Logger(BetsService.name);

  constructor(
    @Inject(BETS_REPOSITORY) private readonly repository: BetRepository,
    private readonly mapper: BetMapper,
    private readonly matchOddsService: MatchOddsService,
    private readonly fanPaymentMethodsService: FanPaymentMethodsService,
    private readonly fansService: FansService,
    @Inject(BET_NOTIFIER) private readonly notifier: BetNotifier,
  ) {}

  // ---- Fan ----

  async place(
    user: AuthenticatedUser,
    dto: PlaceBetDto,
  ): Promise<BetResponseDto> {
    const fan = await this.getActiveFanOrFail(user);
    this.assertAmountWithinLimits(dto.amount);
    await this.assertPaymentMethodUsable(dto.fanPaymentMethodId, fan.id);
    // The odds come from the server and are copied into the bet (R5, C11).
    const odds = await this.matchOddsService.getOddsForNewBet(
      dto.matchId,
      dto.selection,
    );

    const entity = new Bet();
    entity.fanId = fan.id;
    entity.matchId = dto.matchId;
    entity.fanPaymentMethodId = dto.fanPaymentMethodId;
    entity.selection = dto.selection;
    entity.amount = dto.amount;
    entity.odds = odds;
    entity.status = BetStatus.PENDING;
    entity.payoutAmount = null;
    entity.cancelledAt = null;
    entity.settledAt = null;

    const response = this.mapper.toResponseDto(await this.save(entity));
    this.notifyPlaced(user.email, response);
    return response;
  }

  async findMine(
    user: AuthenticatedUser,
    status?: BetStatus,
  ): Promise<BetResponseDto[]> {
    const fan = await this.getFanOrFail(user);
    return this.mapper.toResponseDtoList(
      await this.repository.findAll({ fanId: fan.id, status }),
    );
  }

  async findMineOne(
    user: AuthenticatedUser,
    id: number,
  ): Promise<BetResponseDto> {
    const fan = await this.getFanOrFail(user);
    return this.mapper.toResponseDto(await this.getOwnBetOrFail(id, fan.id));
  }

  // Only amount and payment method; before the match starts (C14, R9, P7).
  async update(
    user: AuthenticatedUser,
    id: number,
    dto: UpdateBetDto,
  ): Promise<BetResponseDto> {
    const fan = await this.getActiveFanOrFail(user);
    const bet = await this.getOwnBetOrFail(id, fan.id);
    this.assertPending(bet, 'La apuesta ya no se puede modificar');
    await this.matchOddsService.assertAcceptingBets(
      bet.matchId,
      'La apuesta no se puede modificar porque el partido ya inició o las apuestas están cerradas',
    );
    if (dto.amount !== undefined) {
      this.assertAmountWithinLimits(dto.amount);
      bet.amount = dto.amount;
    }
    if (dto.fanPaymentMethodId !== undefined) {
      await this.assertPaymentMethodUsable(dto.fanPaymentMethodId, fan.id);
      bet.fanPaymentMethodId = dto.fanPaymentMethodId;
    }
    return this.mapper.toResponseDto(await this.save(this.detach(bet)));
  }

  // Only PENDING and while the match accepts bets (C15, R10, P7).
  async cancel(user: AuthenticatedUser, id: number): Promise<BetResponseDto> {
    const fan = await this.getFanOrFail(user);
    const bet = await this.getOwnBetOrFail(id, fan.id);
    this.assertPending(bet, 'La apuesta ya no se puede cancelar');
    await this.matchOddsService.assertAcceptingBets(
      bet.matchId,
      'La apuesta ya no se puede cancelar porque el partido ya inició o las apuestas están cerradas',
    );
    bet.status = BetStatus.CANCELLED;
    bet.cancelledAt = new Date();
    return this.mapper.toResponseDto(await this.save(this.detach(bet)));
  }

  // Active payment methods of the fan of the token (C7).
  async findMyPaymentMethods(
    user: AuthenticatedUser,
  ): Promise<MyPaymentMethodResponseDto[]> {
    const fan = await this.getFanOrFail(user);
    const methods = await this.fanPaymentMethodsService.findByFanId(fan.id);
    return methods
      .filter((method) => method.active)
      .map((method) => ({
        id: method.id,
        alias: method.alias,
        paymentMethodId: method.paymentMethodId,
      }));
  }

  // ---- Sports admin ----

  async findAll(filters: ListBetsQueryDto): Promise<BetResponseDto[]> {
    return this.mapper.toResponseDtoList(
      await this.repository.findAll({
        matchId: filters.matchId,
        status: filters.status,
      }),
    );
  }

  async findOne(id: number): Promise<BetResponseDto> {
    return this.mapper.toResponseDto(await this.getOrFail(id));
  }

  // C13. The match must exist (404 otherwise).
  async findByMatch(
    matchId: number,
    status?: BetStatus,
  ): Promise<BetResponseDto[]> {
    await this.matchOddsService.assertMatchExists(matchId);
    return this.mapper.toResponseDtoList(
      await this.repository.findAll({ matchId, status }),
    );
  }

  // ---- Rules ----

  // R1: the user must have a fan profile.
  private async getFanOrFail(user: AuthenticatedUser): Promise<FanResponseDto> {
    const fan = await this.fansService.findByUserId(user.id);
    if (!fan) {
      throw new ApplicationException(
        ErrorCase.FORBIDDEN,
        'Debe tener un perfil de aficionado para apostar',
      );
    }
    return fan;
  }

  private async getActiveFanOrFail(
    user: AuthenticatedUser,
  ): Promise<FanResponseDto> {
    const fan = await this.getFanOrFail(user);
    if (!fan.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El aficionado ${fan.id} está inactivo`,
      );
    }
    return fan;
  }

  // R7: the payment method must exist, belong to the fan and be active (C7, C8).
  private async assertPaymentMethodUsable(
    fanPaymentMethodId: number,
    fanId: number,
  ): Promise<void> {
    const method =
      await this.fanPaymentMethodsService.findOne(fanPaymentMethodId);
    if (method.fanId !== fanId) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        'El método de pago no pertenece al aficionado',
      );
    }
    if (!method.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        'El método de pago está inactivo',
      );
    }
  }

  // R8 (C9): limits in BET_MIN_AMOUNT / BET_MAX_AMOUNT.
  private assertAmountWithinLimits(amount: number): void {
    const min = readLimit('BET_MIN_AMOUNT', DEFAULT_MIN_AMOUNT);
    const max = readLimit('BET_MAX_AMOUNT', DEFAULT_MAX_AMOUNT);
    if (amount < min || amount > max) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        `El valor de la apuesta debe estar entre ${min} y ${max}`,
      );
    }
  }

  private assertPending(bet: Bet, message: string): void {
    if (bet.status !== BetStatus.PENDING) {
      throw new ApplicationException(ErrorCase.INVALID_STATE, message);
    }
  }

  // A bet of another fan answers 404, so it is not revealed (R18).
  private async getOwnBetOrFail(id: number, fanId: number): Promise<Bet> {
    const bet = await this.repository.findById(id);
    if (!bet || bet.fanId !== fanId) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la apuesta con id ${id}`,
      );
    }
    return bet;
  }

  private async getOrFail(id: number): Promise<Bet> {
    const bet = await this.repository.findById(id);
    if (!bet) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la apuesta con id ${id}`,
      );
    }
    return bet;
  }

  // Drops the loaded relations so save() writes only the bet's own columns
  // (a loaded relation would win over a changed foreign key id).
  private detach(bet: Bet): Bet {
    const copy = Object.assign(new Bet(), bet);
    delete (copy as Partial<Bet>).fan;
    delete (copy as Partial<Bet>).match;
    delete (copy as Partial<Bet>).fanPaymentMethod;
    return copy;
  }

  private async save(entity: Bet): Promise<Bet> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  // C28. Never blocks nor fails the request (R19).
  private notifyPlaced(email: string, bet: BetResponseDto): void {
    void this.notifier
      .notifyBetPlaced({
        betId: bet.id,
        email,
        matchId: bet.match.id,
        homeTeamName: bet.match.homeTeamName,
        awayTeamName: bet.match.awayTeamName,
        selection: bet.selection,
        amount: bet.amount,
        odds: bet.odds,
        potentialPayout: bet.potentialPayout,
      })
      .catch((error) =>
        this.logger.warn(
          `No se pudo notificar la apuesta ${bet.id}: ${String(error)}`,
        ),
      );
  }
}

function readLimit(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
