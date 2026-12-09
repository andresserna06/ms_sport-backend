import { Inject, Injectable } from '@nestjs/common';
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
import { PaymentMethodType } from '../../payment-methods/entities/payment-method-type.enum';
import { PaymentMethodsService } from '../../payment-methods/services/payment-methods.service';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../../payments/ports/payment-gateway.port';
import { InitiatePaymentResult } from '../../payments/types/payment.types';
import { BetCheckoutDto, BetResponseDto } from '../dtos/bet-response.dto';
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
import { roundMoney } from './bet-payment.service';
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
  constructor(
    @Inject(BETS_REPOSITORY) private readonly repository: BetRepository,
    private readonly mapper: BetMapper,
    private readonly matchOddsService: MatchOddsService,
    private readonly fanPaymentMethodsService: FanPaymentMethodsService,
    private readonly fansService: FansService,
    private readonly paymentMethodsService: PaymentMethodsService,
    @Inject(PAYMENT_GATEWAY) private readonly paymentGateway: PaymentGateway,
  ) {}

  // ---- Fan ----

  async place(
    user: AuthenticatedUser,
    dto: PlaceBetDto,
  ): Promise<BetResponseDto> {
    const fan = await this.getActiveFanOrFail(user);
    this.assertAmountWithinLimits(dto.amount);
    const methodType = await this.getChargeableMethodType(
      dto.fanPaymentMethodId,
      fan.id,
    );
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
    // It plays (PENDING) once the gateway confirms the payment; the "bet
    // placed" notice is sent then (BetPaymentService).
    entity.status = BetStatus.AWAITING_PAYMENT;
    entity.payoutAmount = null;
    entity.cancelledAt = null;
    entity.settledAt = null;
    entity.fanEmail = user.email ?? null;
    entity.refundedAmount = 0;

    return this.startBetPayment(await this.save(entity), methodType);
  }

  // A new checkout for a bet not paid yet (the fan closed the checkout or the
  // payment was rejected), while the match accepts bets.
  async retryPayment(
    user: AuthenticatedUser,
    id: number,
  ): Promise<BetResponseDto> {
    const fan = await this.getActiveFanOrFail(user);
    const bet = await this.getOwnBetOrFail(id, fan.id);
    if (
      bet.status !== BetStatus.AWAITING_PAYMENT &&
      bet.status !== BetStatus.PAYMENT_FAILED
    ) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        'La apuesta no tiene un pago pendiente',
      );
    }
    await this.matchOddsService.assertAcceptingBets(
      bet.matchId,
      'La apuesta no se puede pagar porque el partido ya inició o las apuestas están cerradas',
    );
    const methodType = await this.getChargeableMethodType(
      bet.fanPaymentMethodId,
      fan.id,
    );
    bet.status = BetStatus.AWAITING_PAYMENT;
    return this.startBetPayment(bet, methodType);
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
  // A paid bet that raises its amount pays the difference by checkout and
  // keeps its current amount until the gateway confirms; lowering it registers
  // the refund of the difference.
  async update(
    user: AuthenticatedUser,
    id: number,
    dto: UpdateBetDto,
  ): Promise<BetResponseDto> {
    const fan = await this.getActiveFanOrFail(user);
    const bet = await this.getOwnBetOrFail(id, fan.id);
    if (
      bet.status !== BetStatus.PENDING &&
      bet.status !== BetStatus.AWAITING_PAYMENT
    ) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        'La apuesta ya no se puede modificar',
      );
    }
    await this.matchOddsService.assertAcceptingBets(
      bet.matchId,
      'La apuesta no se puede modificar porque el partido ya inició o las apuestas están cerradas',
    );
    if (dto.amount !== undefined) this.assertAmountWithinLimits(dto.amount);
    if (dto.fanPaymentMethodId !== undefined) {
      await this.assertPaymentMethodUsable(dto.fanPaymentMethodId, fan.id);
    }
    const newAmount = dto.amount ?? bet.amount;
    const newMethodId = dto.fanPaymentMethodId ?? bet.fanPaymentMethodId;

    // Not paid yet: a new checkout for the new values.
    if (bet.status === BetStatus.AWAITING_PAYMENT) {
      const methodType = await this.getChargeableMethodType(
        newMethodId,
        fan.id,
      );
      bet.amount = newAmount;
      bet.fanPaymentMethodId = newMethodId;
      return this.startBetPayment(bet, methodType);
    }

    // Bets placed before payments existed are changed as before.
    if (bet.paidAt === null) {
      bet.amount = newAmount;
      bet.fanPaymentMethodId = newMethodId;
      return this.mapper.toResponseDto(await this.save(this.detach(bet)));
    }

    if (newAmount > bet.amount) {
      return this.startRaisePayment(bet, newAmount, newMethodId, fan.id);
    }
    if (newMethodId !== bet.fanPaymentMethodId) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'En una apuesta pagada el método de pago solo cambia al aumentar el valor: es la tarjeta con la que se cobra la diferencia',
      );
    }
    if (newAmount < bet.amount) {
      bet.refundedAmount = roundMoney(
        bet.refundedAmount + (bet.amount - newAmount),
      );
      bet.amount = newAmount;
    }
    // Any change drops a raise still waiting for its payment.
    bet.pendingAmount = null;
    bet.pendingFanPaymentMethodId = null;
    bet.adjustmentReference = null;
    return this.mapper.toResponseDto(await this.save(this.detach(bet)));
  }

  // PENDING or not paid yet, while the match accepts bets (C15, R10, P7).
  // A paid bet registers the refund of its amount.
  async cancel(user: AuthenticatedUser, id: number): Promise<BetResponseDto> {
    const fan = await this.getFanOrFail(user);
    const bet = await this.getOwnBetOrFail(id, fan.id);
    if (
      bet.status !== BetStatus.PENDING &&
      bet.status !== BetStatus.AWAITING_PAYMENT
    ) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        'La apuesta ya no se puede cancelar',
      );
    }
    await this.matchOddsService.assertAcceptingBets(
      bet.matchId,
      'La apuesta ya no se puede cancelar porque el partido ya inició o las apuestas están cerradas',
    );
    if (bet.paidAt !== null) {
      bet.refundedAmount = roundMoney(bet.refundedAmount + bet.amount);
    }
    bet.status = BetStatus.CANCELLED;
    bet.cancelledAt = new Date();
    bet.pendingAmount = null;
    bet.pendingFanPaymentMethodId = null;
    bet.adjustmentReference = null;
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
  ): Promise<{ paymentMethodId: number }> {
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
    return method;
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

  // Electronic payment is by card only, as for tickets (GE-04).
  private async getChargeableMethodType(
    fanPaymentMethodId: number,
    fanId: number,
  ): Promise<PaymentMethodType> {
    const method = await this.assertPaymentMethodUsable(
      fanPaymentMethodId,
      fanId,
    );
    const paymentMethod = await this.paymentMethodsService.findOne(
      method.paymentMethodId,
    );
    if (paymentMethod.type !== PaymentMethodType.CARD) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        `El método de pago ${paymentMethod.type} no está soportado para pagar apuestas en este momento`,
      );
    }
    return paymentMethod.type;
  }

  // Starts the checkout of the bet amount and keeps its reference.
  private async startBetPayment(
    bet: Bet,
    methodType: PaymentMethodType,
  ): Promise<BetResponseDto> {
    const payment = await this.paymentGateway.initiatePayment({
      purpose: 'BET',
      betId: bet.id,
      amount: bet.amount,
      currency: 'COP',
      description: `Bet ${bet.id} match ${bet.matchId}`,
      fanId: bet.fanId,
      fanPaymentMethodId: bet.fanPaymentMethodId,
      paymentMethodType: methodType,
    });
    const copy = this.detach(bet);
    copy.paymentGateway = payment.gateway;
    copy.paymentReference = payment.reference;
    if (payment.status === 'FAILED') copy.status = BetStatus.PAYMENT_FAILED;
    const saved = await this.save(copy);
    return {
      ...this.mapper.toResponseDto(saved),
      checkout: toCheckout(payment, bet.amount),
    };
  }

  // Raise of a paid bet: checkout of the difference; the new amount waits in
  // pendingAmount until the gateway confirms (BetPaymentService).
  private async startRaisePayment(
    bet: Bet,
    newAmount: number,
    newMethodId: number,
    fanId: number,
  ): Promise<BetResponseDto> {
    const methodType = await this.getChargeableMethodType(newMethodId, fanId);
    const difference = roundMoney(newAmount - bet.amount);
    const payment = await this.paymentGateway.initiatePayment({
      purpose: 'BET',
      betId: bet.id,
      amount: difference,
      currency: 'COP',
      description: `Bet ${bet.id} raise to ${newAmount}`,
      fanId: bet.fanId,
      fanPaymentMethodId: newMethodId,
      paymentMethodType: methodType,
    });
    if (payment.status === 'FAILED') {
      throw new ApplicationException(
        ErrorCase.SERVICE_UNAVAILABLE,
        'No se pudo iniciar el pago de la diferencia. Intenta de nuevo',
      );
    }
    bet.pendingAmount = newAmount;
    bet.pendingFanPaymentMethodId = newMethodId;
    bet.adjustmentReference = payment.reference;
    const saved = await this.save(this.detach(bet));
    return {
      ...this.mapper.toResponseDto(saved),
      checkout: toCheckout(payment, difference),
    };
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
}

function toCheckout(
  payment: InitiatePaymentResult,
  amount: number,
): BetCheckoutDto {
  return {
    gateway: payment.gateway,
    reference: payment.reference,
    status: payment.status,
    checkoutUrl: payment.checkoutUrl ?? null,
    amount,
  };
}

function readLimit(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
