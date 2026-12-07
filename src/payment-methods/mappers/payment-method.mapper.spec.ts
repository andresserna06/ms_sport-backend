import { PaymentMethod } from '../entities/payment-method.entity';
import { PaymentMethodType } from '../entities/payment-method-type.enum';
import { PaymentMethodMapper } from './payment-method.mapper';

describe('PaymentMethodMapper', () => {
  const mapper = new PaymentMethodMapper();
  const dto = { type: PaymentMethodType.CARD };

  it('creates an entity from the DTO', () => {
    const entity = mapper.toEntity(dto);

    expect(entity).toBeInstanceOf(PaymentMethod);
    expect(entity.type).toBe(PaymentMethodType.CARD);
  });

  it('keeps type immutable on replace and keeps id', () => {
    const existing = Object.assign(new PaymentMethod(), {
      id: 7,
      type: PaymentMethodType.PSE,
    });

    const replaced = mapper.replaceEntity(existing, {});

    expect(replaced.id).toBe(7);
    expect(replaced.type).toBe(PaymentMethodType.PSE);
  });

  it('maps an entity to the response and to a list', () => {
    const entity = Object.assign(mapper.toEntity(dto), { id: 3 });

    const response = mapper.toResponseDto(entity);

    expect(response).toEqual({ id: 3, type: PaymentMethodType.CARD });
    expect(mapper.toResponseDtoList([entity])).toEqual([response]);
  });
});
