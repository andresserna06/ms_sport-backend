import {
  DuplicateRecordError,
  MissingReferenceError,
  RecordInUseError,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { Venue } from '../entities/venue.entity';
import { VenueMapper } from '../mappers/venue.mapper';
import type { VenueRepository } from '../repositories/venue.repository';
import { VenuesService } from './venues.service';

const dto = {
  name: 'Coliseo Mayor',
  city: 'Manizales',
  address: 'Calle 50 # 20-10',
  capacity: 4000,
  active: true,
  parentVenueId: 1,
};

const noDeps = {
  subVenues: 0,
  activeSubVenues: 0,
  tournaments: 0,
  matches: 0,
  seatingZones: 0,
};

describe('VenuesService', () => {
  let repository: jest.Mocked<VenueRepository>;
  let service: VenuesService;

  beforeEach(() => {
    const defaultEntity = Object.assign(
      new VenueMapper().toEntity({ ...dto, parentVenueId: undefined }),
      { id: 1, parentVenueId: null },
    );

    repository = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue(defaultEntity),
      findDetail: jest.fn().mockResolvedValue(defaultEntity),
      findSubVenues: jest.fn().mockResolvedValue([]),
      existsByNameAndCity: jest.fn().mockResolvedValue(false),
      countDependencies: jest.fn().mockResolvedValue(noDeps),
      save: jest.fn(async (entity: Venue) =>
        Object.assign(entity, { id: entity.id ?? 1 }),
      ),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    service = new VenuesService(repository, new VenueMapper());
  });

  describe('parent venue (hierarchy)', () => {
    const venue = (id: number, parentVenueId: number | null, active = true) =>
      Object.assign(new VenueMapper().toEntity({ ...dto, active }), {
        id,
        parentVenueId,
      });

    it('answers 400 when a venue is its own parent', async () => {
      repository.findById.mockResolvedValue(venue(4, null));

      await expect(
        service.update(4, { ...dto, parentVenueId: 4 }),
      ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('answers 400 when the new parent is a descendant of the venue', async () => {
      const venues = new Map([
        [4, venue(4, null)],
        [5, venue(5, 4)],
        [6, venue(6, 5)],
      ]);
      repository.findById.mockImplementation(
        async (id) => venues.get(id) ?? null,
      );

      await expect(
        service.update(4, { ...dto, parentVenueId: 6 }),
      ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_OPERATION });
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('answers 409 when the new parent is inactive', async () => {
      const venues = new Map([
        [4, venue(4, null)],
        [9, venue(9, null, false)],
      ]);
      repository.findById.mockImplementation(
        async (id) => venues.get(id) ?? null,
      );

      await expect(
        service.update(4, { ...dto, parentVenueId: 9 }),
      ).rejects.toMatchObject({ errorCase: ErrorCase.INVALID_STATE });
    });

    it('answers 404 when the parent does not exist', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(
        service.create({ ...dto, parentVenueId: 9 }),
      ).rejects.toMatchObject({ errorCase: ErrorCase.NOT_FOUND });
    });

    it('accepts a valid parent', async () => {
      const v4 = venue(4, null);
      const v5 = venue(5, null);
      const venues = new Map([
        [4, v4],
        [5, v5],
      ]);
      repository.findById.mockImplementation(
        async (id) => venues.get(id) ?? null,
      );
      repository.findDetail.mockResolvedValue(v4);

      await expect(
        service.update(4, { ...dto, parentVenueId: 5 }),
      ).resolves.toMatchObject({ id: 4 });
    });
  });

  const existing = () =>
    Object.assign(new VenueMapper().toEntity(dto), { id: 4 });

  it('creates a record and rejects duplicate name in same city and parent', async () => {
    await expect(service.create(dto)).resolves.toMatchObject({ id: 1 });
    expect(repository.save).toHaveBeenCalled();

    repository.existsByNameAndCity.mockResolvedValueOnce(true);
    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.ALREADY_EXISTS,
    });
  });

  it('answers 409 when a unique value is repeated at DB level', async () => {
    repository.save.mockRejectedValue(new DuplicateRecordError());

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.ALREADY_EXISTS,
    });
  });

  it('answers 404 naming the missing reference', async () => {
    repository.save.mockRejectedValue(
      new MissingReferenceError('FK_venues_parent_venue'),
    );

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
      message: 'No existe el escenario padre',
    });
  });

  it('lists active venues by default and supports filters and subvenues', async () => {
    repository.findAll.mockResolvedValue([existing()]);

    await expect(service.findAll()).resolves.toHaveLength(1);
    expect(repository.findAll).toHaveBeenCalledWith({
      active: true,
      name: undefined,
      city: undefined,
      parentVenueId: undefined,
    });

    repository.findSubVenues.mockResolvedValue([existing()]);
    await expect(service.findSubVenues(1)).resolves.toHaveLength(1);
    expect(repository.findSubVenues).toHaveBeenCalledWith(1, true);
  });

  it('answers 404 for an unknown id', async () => {
    repository.findDetail.mockResolvedValue(null);

    await expect(service.findOne(9)).rejects.toBeInstanceOf(
      ApplicationException,
    );
    await expect(service.findOne(9)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
      message: 'No existe el escenario con id 9',
    });
  });

  it('deactivates and activates venues respecting parent/child active state', async () => {
    const parent = existing();
    repository.findById.mockResolvedValue(parent);
    repository.findDetail.mockResolvedValue(parent);

    repository.countDependencies.mockResolvedValueOnce({
      ...noDeps,
      activeSubVenues: 2,
    });
    await expect(service.deactivate(4)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });

    repository.countDependencies.mockResolvedValueOnce(noDeps);
    await expect(service.deactivate(4)).resolves.toMatchObject({ active: false });

    const inactiveChild = Object.assign(new VenueMapper().toEntity(dto), {
      id: 8,
      active: false,
      parentVenueId: 4,
    });
    repository.findById
      .mockResolvedValueOnce(inactiveChild)
      .mockResolvedValueOnce(parent);
    await expect(service.activate(8)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
  });

  it('removes a record when it has no associated records', async () => {
    repository.findById.mockResolvedValue(existing());

    await expect(service.remove(4)).resolves.toBeUndefined();
    expect(repository.remove).toHaveBeenCalled();
  });

  it('answers 409 naming associated tournaments, matches, seating zones or sub-venues before removing', async () => {
    repository.findById.mockResolvedValue(existing());
    repository.countDependencies.mockResolvedValue({
      subVenues: 1,
      activeSubVenues: 1,
      tournaments: 2,
      matches: 3,
      seatingZones: 4,
    });

    await expect(service.remove(4)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
      message: expect.stringContaining('1 sub-escenario asociado'),
    });
    expect(repository.remove).not.toHaveBeenCalled();
  });

  it('answers 409 when the record is still referenced at DB level', async () => {
    repository.findById.mockResolvedValue(existing());
    repository.remove.mockRejectedValue(new RecordInUseError());

    await expect(service.remove(4)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
  });

  it('rethrows unexpected errors', async () => {
    repository.findById.mockResolvedValue(existing());
    repository.remove.mockRejectedValue(new Error('boom'));

    await expect(service.remove(4)).rejects.toThrow('boom');
  });
});
