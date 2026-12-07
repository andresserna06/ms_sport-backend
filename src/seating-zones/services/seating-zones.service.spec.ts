import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import {
  DuplicateRecordError,
  MissingReferenceError,
  RecordInUseError,
} from '../../common/persistence/database-errors';
import { SeatingZone } from '../entities/seating-zone.entity';
import { SeatingZoneMapper } from '../mappers/seating-zone.mapper';
import type { SeatingZoneRepository } from '../repositories/seating-zone.repository';
import { SeatingZonesService } from './seating-zones.service';

const dto = { venueId: 1, name: 'Norte', capacity: 100, price: 10.5, active: true };

describe('SeatingZonesService', () => {
  let repository: jest.Mocked<SeatingZoneRepository>;
  let venuesService: { findOne: jest.Mock };
  let service: SeatingZonesService;

  beforeEach(() => {
    repository = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      countTickets: jest.fn().mockResolvedValue(0),
      save: jest.fn(async (entity: SeatingZone) =>
        Object.assign(entity, { id: entity.id ?? 1 }),
      ),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    venuesService = { findOne: jest.fn().mockResolvedValue({ id: 1 }) };
    service = new SeatingZonesService(repository, new SeatingZoneMapper(), venuesService as any);
  });

  const existing = () => Object.assign(new SeatingZoneMapper().toEntity(dto), { id: 4 });

  it('creates a record', async () => {
    await expect(service.create(dto)).resolves.toMatchObject({ id: 1 });
  });

  it('answers 409 when a unique value is repeated', async () => {
    repository.save.mockRejectedValue(new DuplicateRecordError());
    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.ALREADY_EXISTS });
  });

  it('answers 404 naming the missing reference', async () => {
    repository.save.mockRejectedValue(new MissingReferenceError('FK_seating_zones_venue'));
    await expect(service.create(dto)).rejects.toMatchObject({ errorCase: ErrorCase.NOT_FOUND, message: 'No existe el escenario' });
  });

  it('lists active records by default', async () => {
    repository.findAll.mockResolvedValue([existing()]);
    await expect(service.findAll()).resolves.toHaveLength(1);
    expect(repository.findAll).toHaveBeenCalledWith({ venueId: undefined, active: true });
  });

  it('lists by venue', async () => {
    repository.findAll.mockResolvedValue([existing()]);
    await expect(service.findByVenue(1, {})).resolves.toHaveLength(1);
    expect(venuesService.findOne).toHaveBeenCalledWith(1);
  });

  it('answers 404 for an unknown id', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(service.findOne(9)).rejects.toBeInstanceOf(ApplicationException);
    await expect(service.findOne(9)).rejects.toMatchObject({ errorCase: ErrorCase.NOT_FOUND });
  });

  it('updates a record', async () => {
    repository.findById.mockResolvedValue(existing());
    await expect(service.update(4, dto)).resolves.toMatchObject({ id: 4 });
  });

  it('deactivates a record', async () => {
    repository.findById.mockResolvedValue(existing());
    await expect(service.deactivate(4)).resolves.toMatchObject({ active: false });
  });

  it('activates a record', async () => {
    repository.findById.mockResolvedValue(Object.assign(existing(), { active: false }));
    await expect(service.activate(4)).resolves.toMatchObject({ active: true });
  });

  it('rejects remove when tickets exist', async () => {
    repository.findById.mockResolvedValue(existing());
    repository.countTickets.mockResolvedValue(2);
    await expect(service.remove(4)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
    expect(repository.remove).not.toHaveBeenCalled();
  });

  it('removes a record', async () => {
    repository.findById.mockResolvedValue(existing());
    await expect(service.remove(4)).resolves.toBeUndefined();
    expect(repository.remove).toHaveBeenCalled();
  });

  it('answers 409 when the record is still referenced', async () => {
    repository.findById.mockResolvedValue(existing());
    repository.remove.mockRejectedValue(new RecordInUseError());
    await expect(service.remove(4)).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
  });

  it('rethrows unexpected errors', async () => {
    repository.findById.mockResolvedValue(existing());
    repository.remove.mockRejectedValue(new Error('boom'));
    await expect(service.remove(4)).rejects.toThrow('boom');
  });
});
