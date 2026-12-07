import { Inject, Injectable } from '@nestjs/common';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { FansService } from '../../fans/services/fans.service';
import { PaymentMethodsService } from '../../payment-methods/services/payment-methods.service';
import { CreateFanPaymentMethodDto } from '../dtos/create-fan-payment-method.dto';
import { FanPaymentMethodResponseDto } from '../dtos/fan-payment-method-response.dto';
import { UpdateFanPaymentMethodDto } from '../dtos/update-fan-payment-method.dto';
import { FanPaymentMethod } from '../entities/fan-payment-method.entity';
import { FanPaymentMethodMapper } from '../mappers/fan-payment-method.mapper';
import {
  FAN_PAYMENT_METHODS_REPOSITORY,
  type FanPaymentMethodRepository,
} from '../repositories/fan-payment-method.repository';
import { validatePaymentMethodReference } from '../validators/payment-method-reference.validator';

const MESSAGES: PersistenceMessages = {
  singular: 'el método de pago del aficionado',
  duplicate: 'El aficionado ya tiene registrado ese método de pago con esa referencia',
  references: {
    FK_fan_payment_methods_fan: 'el aficionado',
    FK_fan_payment_methods_payment_method: 'el método de pago',
  },
};

@Injectable()
export class FanPaymentMethodsService {
  constructor(
    @Inject(FAN_PAYMENT_METHODS_REPOSITORY)
    private readonly repository: FanPaymentMethodRepository,
    private readonly mapper: FanPaymentMethodMapper,
    private readonly fansService: FansService,
    private readonly paymentMethodsService: PaymentMethodsService,
  ) {}

  async create(
    dto: CreateFanPaymentMethodDto,
  ): Promise<FanPaymentMethodResponseDto> {
    await this.assertFanIsActive(dto.fanId, true);
    await this.assertReferenceMatchesType(dto);
    const saved = await this.save(this.mapper.toEntity(dto));
    return this.mapper.toResponseDto(saved);
  }

  async findAll(fanId?: number): Promise<FanPaymentMethodResponseDto[]> {
    if (fanId !== undefined) {
      await this.fansService.findOne(fanId);
      return this.mapper.toResponseDtoList(await this.repository.findByFanId(fanId));
    }
    return this.mapper.toResponseDtoList(await this.repository.findAll());
  }

  async findByFanId(fanId: number): Promise<FanPaymentMethodResponseDto[]> {
    await this.fansService.findOne(fanId);
    return this.mapper.toResponseDtoList(await this.repository.findByFanId(fanId));
  }

  async findOne(id: number): Promise<FanPaymentMethodResponseDto> {
    return this.mapper.toResponseDto(await this.getOrFail(id));
  }

  async update(
    id: number,
    dto: UpdateFanPaymentMethodDto,
  ): Promise<FanPaymentMethodResponseDto> {
    const entity = await this.getOrFail(id);
    await this.assertFanIsActive(dto.fanId, entity.fanId !== dto.fanId);
    await this.assertReferenceMatchesType(dto);
    const saved = await this.save(this.mapper.replaceEntity(entity, dto));
    return this.mapper.toResponseDto(saved);
  }

  async deactivate(id: number): Promise<FanPaymentMethodResponseDto> {
    const entity = await this.getOrFail(id);
    if (!entity.active) return this.mapper.toResponseDto(entity);
    entity.active = false;
    const saved = await this.save(entity);
    return this.mapper.toResponseDto(saved);
  }

  async remove(id: number): Promise<void> {
    const entity = await this.getOrFail(id);
    try {
      await this.repository.remove(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  private async assertReferenceMatchesType(
    dto: CreateFanPaymentMethodDto,
  ): Promise<void> {
    const method = await this.paymentMethodsService.findOne(dto.paymentMethodId);
    validatePaymentMethodReference(method.type, dto.reference.trim());
  }

  private async assertFanIsActive(fanId: number, checkFan: boolean): Promise<void> {
    if (!checkFan) return;
    const fan = await this.fansService.findOne(fanId);
    if (!fan.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El aficionado ${fanId} está inactivo`,
      );
    }
  }

  private async getOrFail(id: number): Promise<FanPaymentMethod> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe el método de pago del aficionado con id ${id}`,
      );
    }
    return entity;
  }

  private async save(entity: FanPaymentMethod): Promise<FanPaymentMethod> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }
}
