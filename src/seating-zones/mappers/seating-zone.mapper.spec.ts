import { SeatingZone } from '../entities/seating-zone.entity';
import { SeatingZoneMapper } from './seating-zone.mapper';

describe('SeatingZoneMapper', () => {
  const mapper = new SeatingZoneMapper();
  const dto = { venueId: 1, name: 'Norte', capacity: 100, price: 10.5, active: true };

  it('creates an entity from the DTO', () => {
    const entity = mapper.toEntity(dto);

    expect(entity).toBeInstanceOf(SeatingZone);
    expect(entity.venueId).toBe(1);
    expect(entity.name).toBe('Norte');
    expect(entity.capacity).toBe(100);
    expect(entity.price).toBe(10.5);
    expect(entity.active).toBe(true);
  });

  it('replaces the editable fields and keeps the id', () => {
    const existing = Object.assign(new SeatingZone(), { id: 7, active: false });

    const replaced = mapper.replaceEntity(existing, dto);

    expect(replaced.id).toBe(7);
    expect(replaced.active).toBe(true);
  });

  it('maps an entity to the response and to a list', () => {
    const entity = Object.assign(mapper.toEntity(dto), { id: 3 });

    const response = mapper.toResponseDto(entity);

    expect(response).toEqual({
      id: 3,
      venueId: 1,
      name: 'Norte',
      capacity: 100,
      price: 10.5,
      active: true,
    });
    expect(mapper.toResponseDtoList([entity])).toEqual([response]);
  });
});
