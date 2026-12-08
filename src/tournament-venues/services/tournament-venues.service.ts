import { Inject, Injectable } from '@nestjs/common';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { VenuesService } from '../../venues/services/venues.service';
import { CreateTournamentVenueDto } from '../dtos/create-tournament-venue.dto';
import { TournamentVenueResponseDto } from '../dtos/tournament-venue-response.dto';
import { UpdateTournamentVenueDto } from '../dtos/update-tournament-venue.dto';
import { TournamentVenue } from '../entities/tournament-venue.entity';
import { TournamentVenueMapper } from '../mappers/tournament-venue.mapper';
import {
  TOURNAMENT_VENUES_REPOSITORY,
  type TournamentSummary,
  type TournamentVenueFilter,
  type TournamentVenueRepository,
} from '../repositories/tournament-venue.repository';

const MESSAGES: PersistenceMessages = {
  singular: 'la asignación del escenario al torneo',
  duplicate: 'El escenario ya está asignado a ese torneo',
  references: {
    FK_tournament_venues_tournament: 'el torneo',
    FK_tournament_venues_venue: 'el escenario',
  },
};

@Injectable()
export class TournamentVenuesService {
  constructor(
    @Inject(TOURNAMENT_VENUES_REPOSITORY)
    private readonly repository: TournamentVenueRepository,
    private readonly venuesService: VenuesService,
    private readonly mapper: TournamentVenueMapper,
  ) {}

  async create(
    dto: CreateTournamentVenueDto,
  ): Promise<TournamentVenueResponseDto> {
    await this.validateAssignment(dto.tournamentId, dto.venueId);
    const saved = await this.save(this.mapper.toEntity(dto));
    return this.getDetailOrFail(saved.id);
  }

  assign(
    tournamentId: number,
    venueId: number,
  ): Promise<TournamentVenueResponseDto> {
    return this.create({ tournamentId, venueId });
  }

  async isVenueAssignedToTournament(
    tournamentId: number,
    venueId: number,
  ): Promise<boolean> {
    return this.repository.existsByTournamentAndVenue(tournamentId, venueId);
  }

  async findAll(
    filter: TournamentVenueFilter = {},
  ): Promise<TournamentVenueResponseDto[]> {
    return this.mapper.toResponseDtoList(await this.repository.findAll(filter));
  }

  async findByTournament(
    tournamentId: number,
  ): Promise<TournamentVenueResponseDto[]> {
    await this.getTournamentOrFail(tournamentId);
    return this.findAll({ tournamentId });
  }

  async findByVenue(venueId: number): Promise<TournamentVenueResponseDto[]> {
    await this.venuesService.findOne(venueId);
    return this.findAll({ venueId });
  }

  async findOne(id: number): Promise<TournamentVenueResponseDto> {
    return this.getDetailOrFail(id);
  }

  async update(
    id: number,
    dto: UpdateTournamentVenueDto,
  ): Promise<TournamentVenueResponseDto> {
    const entity = await this.getOrFail(id);
    if (
      entity.tournamentId !== dto.tournamentId ||
      entity.venueId !== dto.venueId
    ) {
      await this.validateAssignment(dto.tournamentId, dto.venueId, id);
    }
    const saved = await this.save(this.mapper.replaceEntity(entity, dto));
    return this.getDetailOrFail(saved.id);
  }

  async remove(id: number): Promise<void> {
    const entity = await this.getOrFail(id);
    await this.removeEntity(entity);
  }

  async unassign(tournamentId: number, venueId: number): Promise<void> {
    await this.getTournamentOrFail(tournamentId);
    await this.venuesService.findOne(venueId);
    const entity = await this.repository.findByTournamentAndVenue(
      tournamentId,
      venueId,
    );
    if (!entity) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `El escenario ${venueId} no está asignado al torneo ${tournamentId}`,
      );
    }
    await this.removeEntity(entity);
  }

  private async removeEntity(entity: TournamentVenue): Promise<void> {
    const matchCount = await this.repository.countMatchesInTournamentUsingVenue(
      entity.tournamentId,
      entity.venueId,
    );
    if (matchCount > 0) {
      const label =
        matchCount === 1 ? 'partido asociado' : 'partidos asociados';
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se puede retirar el escenario ${entity.venueId} del torneo ${entity.tournamentId} porque tiene ${matchCount} ${label} en este torneo`,
      );
    }

    try {
      await this.repository.remove(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  private async validateAssignment(
    tournamentId: number,
    venueId: number,
    excludeId?: number,
  ): Promise<void> {
    const tournament = await this.getTournamentOrFail(tournamentId);
    if (!tournament.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El torneo "${tournament.name}" está inactivo y no admite asignación de escenarios`,
      );
    }

    const venue = await this.venuesService.findOne(venueId);
    if (!venue.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El escenario "${venue.name}" está inactivo y no puede asignarse a un torneo`,
      );
    }

    const existing = await this.repository.findByTournamentAndVenue(
      tournamentId,
      venueId,
    );
    if (existing && existing.id !== excludeId) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        `El escenario "${venue.name}" ya está asignado al torneo "${tournament.name}"`,
      );
    }
  }

  private async getTournamentOrFail(
    tournamentId: number,
  ): Promise<TournamentSummary> {
    const tournament = await this.repository.findTournamentById(tournamentId);
    if (!tournament) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe un torneo con el id ${tournamentId}`,
      );
    }
    return tournament;
  }

  private async getOrFail(id: number): Promise<TournamentVenue> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la asignación del escenario al torneo con id ${id}`,
      );
    }
    return entity;
  }

  private async getDetailOrFail(id: number): Promise<TournamentVenueResponseDto> {
    const detail = await this.repository.findDetail(id);
    if (!detail) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la asignación del escenario al torneo con id ${id}`,
      );
    }
    return this.mapper.toResponseDto(detail);
  }

  private async save(entity: TournamentVenue): Promise<TournamentVenue> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }
}
