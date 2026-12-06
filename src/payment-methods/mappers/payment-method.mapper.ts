import { Injectable } from '@nestjs/common';
import { CreatePaymentMethodDto } from '../dtos/create-payment-method.dto';
import { PaymentMethodResponseDto } from '../dtos/payment-method-response.dto';
import { UpdatePaymentMethodDto } from '../dtos/update-payment-method.dto';
import { PaymentMethod } from '../entities/payment-method.entity';

@Injectable()
export class PaymentMethodMapper {
  toEntity(dto: CreatePaymentMethodDto): PaymentMethod {
    const entity = new PaymentMethod();
    entity.type = dto.type;
    return entity;
  }

  // type cannot be edited once created.
  replaceEntity(
    entity: PaymentMethod,
    _dto: UpdatePaymentMethodDto,
  ): PaymentMethod {
    return entity;
  }

  toResponseDto(entity: PaymentMethod): PaymentMethodResponseDto {
    return {
      id: entity.id,
      type: entity.type,
    };
  }

  toResponseDtoList(entities: PaymentMethod[]): PaymentMethodResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
