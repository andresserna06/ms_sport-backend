import { Injectable } from '@nestjs/common';
import { CreateFanPaymentMethodDto } from '../dtos/create-fan-payment-method.dto';
import { FanPaymentMethodResponseDto } from '../dtos/fan-payment-method-response.dto';
import { UpdateFanPaymentMethodDto } from '../dtos/update-fan-payment-method.dto';
import { FanPaymentMethod } from '../entities/fan-payment-method.entity';

@Injectable()
export class FanPaymentMethodMapper {
  toEntity(dto: CreateFanPaymentMethodDto): FanPaymentMethod {
    const entity = new FanPaymentMethod();
    entity.fanId = dto.fanId;
    entity.paymentMethodId = dto.paymentMethodId;
    entity.alias = dto.alias;
    entity.reference = dto.reference;
    entity.active = dto.active ?? true;
    return entity;
  }

  replaceEntity(
    entity: FanPaymentMethod,
    dto: UpdateFanPaymentMethodDto,
  ): FanPaymentMethod {
    entity.fanId = dto.fanId;
    entity.paymentMethodId = dto.paymentMethodId;
    entity.alias = dto.alias;
    entity.reference = dto.reference;
    entity.active = dto.active ?? entity.active;
    return entity;
  }

  toResponseDto(entity: FanPaymentMethod): FanPaymentMethodResponseDto {
    return {
      id: entity.id,
      fanId: entity.fanId,
      paymentMethodId: entity.paymentMethodId,
      alias: entity.alias,
      reference: entity.reference,
      active: entity.active,
    };
  }

  toResponseDtoList(
    entities: FanPaymentMethod[],
  ): FanPaymentMethodResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
