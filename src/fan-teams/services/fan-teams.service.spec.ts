import {
  DuplicateRecordError,
  MissingReferenceError,
  RecordInUseError,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { FansService } from '../../fans/services/fans.service';
import { TeamsService } from '../../teams/services/teams.service';
import { FanTeam } from '../entities/fan-team.entity';
import { FanTeamMapper } from '../mappers/fan-team.mapper';
import type { FanTeamRepository } from '../repositories/fan-team.repository';
import { FanTeamsService } from './fan-teams.service';

const dto = { fanId: 1, teamId: 1 };

const activeFan = { id: 1, userId: 10, active: true };
const activeTeam = {
  id: 1,
  name: 'Atlético Nacional',
  city: 'Medellín',
  contactEmail: 'contacto@nacional.co',
  foundedYear: 1947,
  active: true,
  groupId: null,
  logo: null,
};

describe('FanTeamsService', () => {
  let repository: jest.Mocked<FanTeamRepository>;
  let fansService: jest.Mocked<Pick<FansService, 'findOne'>>;
  let teamsService: jest.Mocked<Pick<TeamsService, 'findOne'>>;
  let service: FanTeamsService;

  beforeEach(() => {
    const saved = Object.assign(new FanTeamMapper().toEntity(dto), { id: 1 });
    repository = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findDetail: jest.fn().mockResolvedValue(saved),
      findByFanAndTeam: jest.fn().mockResolvedValue(null),
      save: jest.fn(async (entity: FanTeam) =>
        Object.assign(entity, { id: entity.id ?? 1 }),
      ),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    fansService = { findOne: jest.fn().mockResolvedValue(activeFan) };
    teamsService = {
      findOne: jest.fn().mockResolvedValue(activeTeam as any),
    };

    service = new FanTeamsService(
      repository,
      fansService as unknown as FansService,
      teamsService as unknown as TeamsService,
      new FanTeamMapper(),
    );
  });

  const existing = () =>
    Object.assign(new FanTeamMapper().toEntity(dto), { id: 4 });

  it('creates a record when fan and team are active and not duplicated', async () => {
    await expect(service.create(dto)).resolves.toMatchObject({ id: 1 });
    expect(repository.save).toHaveBeenCalled();
  });

  it('rejects when fan is inactive', async () => {
    fansService.findOne.mockResolvedValue({ ...activeFan, active: false });

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('rejects when team is inactive', async () => {
    teamsService.findOne.mockResolvedValue({
      ...activeTeam,
      active: false,
    } as any);

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('answers 409 when fan already follows the team', async () => {
    repository.findByFanAndTeam.mockResolvedValue(existing());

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
      new MissingReferenceError('FK_fan_teams_fan'),
    );

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
      message: 'No existe el aficionado',
    });
  });

  it('lists teams by fan and fans by team', async () => {
    repository.findAll.mockResolvedValue([existing()]);

    await expect(service.findTeamsByFan(1)).resolves.toHaveLength(1);
    expect(repository.findAll).toHaveBeenCalledWith({ fanId: 1 });

    await expect(service.findFansByTeam(1)).resolves.toHaveLength(1);
    expect(repository.findAll).toHaveBeenCalledWith({ teamId: 1 });
  });

  it('answers 404 for an unknown id', async () => {
    repository.findDetail.mockResolvedValue(null);

    await expect(service.findOne(9)).rejects.toBeInstanceOf(
      ApplicationException,
    );
    await expect(service.findOne(9)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
      message: 'No existe la relación del aficionado con el equipo con id 9',
    });
  });

  it('updates a record', async () => {
    const rec = existing();
    repository.findById.mockResolvedValue(rec);
    repository.findDetail.mockResolvedValue(rec);

    await expect(service.update(4, dto)).resolves.toMatchObject({ id: 4 });
  });

  it('removes a record without deleting fan or team', async () => {
    repository.findById.mockResolvedValue(existing());

    await expect(service.remove(4)).resolves.toBeUndefined();
    expect(repository.remove).toHaveBeenCalled();
  });

  it('answers 409 when the record is still referenced', async () => {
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
