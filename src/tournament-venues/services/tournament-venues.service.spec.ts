import {
  DuplicateRecordError,
  MissingReferenceError,
  RecordInUseError,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { VenuesService } from '../../venues/services/venues.service';
import { TournamentVenue } from '../entities/tournament-venue.entity';
import { TournamentVenueMapper } from '../mappers/tournament-venue.mapper';
import type { TournamentVenueRepository } from '../repositories/tournament-venue.repository';
import { TournamentVenuesService } from './tournament-venues.service';

const dto = { tournamentId: 1, venueId: 1 };

const activeTournament = {
  id: 1,
  name: 'Liga 2026',
  active: true,
};

const activeVenue = {
  id: 1,
  name: 'Estadio Metropolitano',
  city: 'Barranquilla',
  address: 'Vía 40',
  capacity: 46000,
  active: true,
  parentVenueId: null,
  parentVenue: null,
  subVenuesCount: 0,
};

describe('TournamentVenuesService', () => {
  let repository: jest.Mocked<TournamentVenueRepository>;
  let venuesService: jest.Mocked<Pick<VenuesService, 'findOne'>>;
  let service: TournamentVenuesService;

  beforeEach(() => {
    const savedEntity = Object.assign(new TournamentVenueMapper().toEntity(dto), {
      id: 1,
    });

    repository = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findDetail: jest.fn().mockResolvedValue(savedEntity),
      findTournamentById: jest.fn().mockResolvedValue(activeTournament),
      findByTournamentAndVenue: jest.fn().mockResolvedValue(null),
      existsByTournamentAndVenue: jest.fn().mockResolvedValue(true),
      countMatchesInTournamentUsingVenue: jest.fn().mockResolvedValue(0),
      save: jest.fn(async (entity: TournamentVenue) =>
        Object.assign(entity, { id: entity.id ?? 1 }),
      ),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    venuesService = {
      findOne: jest.fn().mockResolvedValue(activeVenue),
    };

    service = new TournamentVenuesService(
      repository,
      venuesService as unknown as VenuesService,
      new TournamentVenueMapper(),
    );
  });

  const existing = () =>
    Object.assign(new TournamentVenueMapper().toEntity(dto), { id: 4 });

  it('creates a record when tournament and venue are active and not duplicated', async () => {
    await expect(service.create(dto)).resolves.toMatchObject({ id: 1 });
    expect(repository.save).toHaveBeenCalled();
  });

  it('rejects assignment when venue is inactive', async () => {
    venuesService.findOne.mockResolvedValue({ ...activeVenue, active: false });

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('rejects assignment when tournament is inactive', async () => {
    repository.findTournamentById.mockResolvedValue({
      ...activeTournament,
      active: false,
    });

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('answers 409 when association already exists', async () => {
    repository.findByTournamentAndVenue.mockResolvedValue(existing());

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
      new MissingReferenceError('FK_tournament_venues_tournament'),
    );

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
      message: 'No existe el torneo',
    });
  });

  it('lists records by tournament and by venue', async () => {
    repository.findAll.mockResolvedValue([existing()]);

    await expect(service.findByTournament(1)).resolves.toHaveLength(1);
    expect(repository.findAll).toHaveBeenCalledWith({ tournamentId: 1 });

    await expect(service.findByVenue(1)).resolves.toHaveLength(1);
    expect(repository.findAll).toHaveBeenCalledWith({ venueId: 1 });
  });

  it('answers 404 for an unknown id', async () => {
    repository.findDetail.mockResolvedValue(null);

    await expect(service.findOne(9)).rejects.toBeInstanceOf(
      ApplicationException,
    );
    await expect(service.findOne(9)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
      message: 'No existe la asignación del escenario al torneo con id 9',
    });
  });

  it('updates a record', async () => {
    const rec = existing();
    repository.findById.mockResolvedValue(rec);
    repository.findDetail.mockResolvedValue(rec);

    await expect(service.update(4, dto)).resolves.toMatchObject({ id: 4 });
  });

  it('removes a record when no tournament matches use the venue', async () => {
    repository.findById.mockResolvedValue(existing());

    await expect(service.remove(4)).resolves.toBeUndefined();
    expect(repository.remove).toHaveBeenCalled();
  });

  it('blocks removal with 409 when tournament matches use the venue', async () => {
    repository.findById.mockResolvedValue(existing());
    repository.countMatchesInTournamentUsingVenue.mockResolvedValue(2);

    await expect(service.remove(4)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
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

  it('tells whether a venue is assigned to a tournament', async () => {
    repository.existsByTournamentAndVenue.mockResolvedValue(false);

    await expect(service.isVenueAssignedToTournament(1, 2)).resolves.toBe(
      false,
    );
    expect(repository.existsByTournamentAndVenue).toHaveBeenCalledWith(1, 2);
  });
});
