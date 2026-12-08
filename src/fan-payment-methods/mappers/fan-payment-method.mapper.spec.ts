import { FanPaymentMethod } from '../entities/fan-payment-method.entity';
import { FanPaymentMethodMapper } from './fan-payment-method.mapper';

describe('FanPaymentMethodMapper', () => {
  const mapper = new FanPaymentMethodMapper();
  const dto = {
    fanId: 1,
    paymentMethodId: 1,
    alias: 'Visa personal',
    reference: '1234',
    active: true,
  };

  it('creates an entity from the DTO', () => {
    const entity = mapper.toEntity(dto);

    expect(entity).toBeInstanceOf(FanPaymentMethod);
    expect(entity.fanId).toBe(1);
    expect(entity.paymentMethodId).toBe(1);
    expect(entity.alias).toBe('Visa personal');
    expect(entity.reference).toBe('1234');
    expect(entity.active).toBe(true);
  });

  it('replaces the editable fields and keeps the id', () => {
    const existing = Object.assign(new FanPaymentMethod(), { id: 7, active: false });

    const replaced = mapper.replaceEntity(existing, dto);

    expect(replaced.id).toBe(7);
    expect(replaced.reference).toBe('1234');
  });

  it('maps an entity to the response and to a list', () => {
    const entity = Object.assign(mapper.toEntity(dto), { id: 3 });

    const response = mapper.toResponseDto(entity);

    expect(response).toEqual({
      id: 3,
      fanId: 1,
      paymentMethodId: 1,
      alias: 'Visa personal',
      reference: '1234',
      active: true,
    });
    expect(mapper.toResponseDtoList([entity])).toEqual([response]);
  });
});
