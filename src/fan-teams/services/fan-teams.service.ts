import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { FansService } from '../../fans/services/fans.service';
import { TeamResponseDto } from '../../teams/dtos/team-response.dto';
import { TeamsService } from '../../teams/services/teams.service';
import { CreateFanTeamDto } from '../dtos/create-fan-team.dto';
import { FanTeamResponseDto } from '../dtos/fan-team-response.dto';
import { UpdateFanTeamDto } from '../dtos/update-fan-team.dto';
import { FanTeam } from '../entities/fan-team.entity';
import { FanTeamMapper } from '../mappers/fan-team.mapper';
import {
  FAN_TEAMS_REPOSITORY,
  type FanTeamFilter,
  type FanTeamRepository,
} from '../repositories/fan-team.repository';

const MESSAGES: PersistenceMessages = {
  singular: 'la relación del aficionado con el equipo',
  duplicate: 'El aficionado ya sigue a ese equipo',
  references: {
    FK_fan_teams_fan: 'el aficionado',
    FK_fan_teams_team: 'el equipo',
  },
};

@Injectable()
export class FanTeamsService {
  constructor(
    @Inject(FAN_TEAMS_REPOSITORY)
    private readonly repository: FanTeamRepository,
    private readonly fansService: FansService,
    private readonly teamsService: TeamsService,
    private readonly mapper: FanTeamMapper,
  ) {}

  async create(dto: CreateFanTeamDto): Promise<FanTeamResponseDto> {
    await this.validateAssociation(dto.fanId, dto.teamId);
    const saved = await this.save(this.mapper.toEntity(dto));
    return this.getDetailOrFail(saved.id);
  }

  followTeam(fanId: number, teamId: number): Promise<FanTeamResponseDto> {
    return this.create({ fanId, teamId });
  }

  async findAll(filter: FanTeamFilter = {}): Promise<FanTeamResponseDto[]> {
    return this.mapper.toResponseDtoList(await this.repository.findAll(filter));
  }

  async findTeamsByFan(fanId: number): Promise<FanTeamResponseDto[]> {
    await this.fansService.findOne(fanId);
    return this.findAll({ fanId });
  }

  async findFansByTeam(teamId: number): Promise<FanTeamResponseDto[]> {
    await this.getTeamOrFail(teamId);
    return this.findAll({ teamId });
  }

  async findOne(id: number): Promise<FanTeamResponseDto> {
    return this.getDetailOrFail(id);
  }

  async update(
    id: number,
    dto: UpdateFanTeamDto,
  ): Promise<FanTeamResponseDto> {
    const entity = await this.getOrFail(id);
    if (entity.fanId !== dto.fanId || entity.teamId !== dto.teamId) {
      await this.validateAssociation(dto.fanId, dto.teamId, id);
    }
    const saved = await this.save(this.mapper.replaceEntity(entity, dto));
    return this.getDetailOrFail(saved.id);
  }

  async remove(id: number): Promise<void> {
    const entity = await this.getOrFail(id);
    try {
      await this.repository.remove(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  async unfollowTeam(fanId: number, teamId: number): Promise<void> {
    await this.fansService.findOne(fanId);
    await this.getTeamOrFail(teamId);
    const entity = await this.repository.findByFanAndTeam(fanId, teamId);
    if (!entity) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `El aficionado ${fanId} no sigue al equipo ${teamId}`,
      );
    }
    try {
      await this.repository.remove(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  private async validateAssociation(
    fanId: number,
    teamId: number,
    excludeId?: number,
  ): Promise<void> {
    const fan = await this.fansService.findOne(fanId);
    if (!fan.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El aficionado ${fanId} está inactivo y no puede seguir equipos`,
      );
    }

    const team = await this.getTeamOrFail(teamId);
    if (!team.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El equipo "${team.name}" está inactivo y no está disponible para seguir`,
      );
    }

    const existing = await this.repository.findByFanAndTeam(fanId, teamId);
    if (existing && existing.id !== excludeId) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        `El aficionado ya sigue al equipo "${team.name}"`,
      );
    }
  }

  private async getTeamOrFail(teamId: number): Promise<TeamResponseDto> {
    try {
      return await this.teamsService.findOne(teamId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new ApplicationException(
          ErrorCase.NOT_FOUND,
          `No existe un equipo con el id ${teamId}`,
        );
      }
      throw error;
    }
  }

  private async getOrFail(id: number): Promise<FanTeam> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la relación del aficionado con el equipo con id ${id}`,
      );
    }
    return entity;
  }

  private async getDetailOrFail(id: number): Promise<FanTeamResponseDto> {
    const detail = await this.repository.findDetail(id);
    if (!detail) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la relación del aficionado con el equipo con id ${id}`,
      );
    }
    return this.mapper.toResponseDto(detail);
  }

  private async save(entity: FanTeam): Promise<FanTeam> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }
}
