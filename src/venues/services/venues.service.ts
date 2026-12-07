import { Inject, Injectable } from '@nestjs/common';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { CreateVenueDto } from '../dtos/create-venue.dto';
import { UpdateVenueDto } from '../dtos/update-venue.dto';
import { VenueResponseDto } from '../dtos/venue-response.dto';
import { Venue } from '../entities/venue.entity';
import { VenueMapper } from '../mappers/venue.mapper';
import {
  VENUES_REPOSITORY,
  type VenueDependencies,
  type VenueRepository,
} from '../repositories/venue.repository';

export interface FindVenuesParams {
  active?: boolean;
  all?: boolean;
  name?: string;
  city?: string;
  parentVenueId?: number;
}

const MESSAGES: PersistenceMessages = {
  singular: 'el escenario',
  duplicate: 'Ya existe el escenario con esos datos',
  references: {
    FK_venues_parent_venue: 'el escenario padre',
  },
};

@Injectable()
export class VenuesService {
  constructor(
    @Inject(VENUES_REPOSITORY) private readonly repository: VenueRepository,
    private readonly mapper: VenueMapper,
  ) {}

  async create(dto: CreateVenueDto): Promise<VenueResponseDto> {
    const entity = this.mapper.toEntity(dto);
    await this.assertValidParent(entity.parentVenueId, undefined, undefined);
    await this.ensureNameAvailable(
      entity.name,
      entity.city,
      entity.parentVenueId,
    );
    const saved = await this.save(entity);
    return this.getDetailOrFail(saved.id);
  }

  async findAll(params: FindVenuesParams = {}): Promise<VenueResponseDto[]> {
    const venues = await this.repository.findAll({
      active: params.all ? undefined : (params.active ?? true),
      name: params.name?.trim() || undefined,
      city: params.city?.trim() || undefined,
      parentVenueId: params.parentVenueId,
    });
    return this.mapper.toResponseDtoList(venues);
  }

  async findOne(id: number): Promise<VenueResponseDto> {
    return this.getDetailOrFail(id);
  }

  async findSubVenues(
    id: number,
    params: Pick<FindVenuesParams, 'active' | 'all'> = {},
  ): Promise<VenueResponseDto[]> {
    await this.getOrFail(id);
    const subVenues = await this.repository.findSubVenues(
      id,
      params.all ? undefined : (params.active ?? true),
    );
    return this.mapper.toResponseDtoList(subVenues);
  }

  async update(id: number, dto: UpdateVenueDto): Promise<VenueResponseDto> {
    const entity = await this.getOrFail(id);
    const currentParentId = entity.parentVenueId;
    const merged = this.mapper.replaceEntity(entity, dto);

    await this.assertValidParent(merged.parentVenueId, id, currentParentId);
    await this.ensureNameAvailable(
      merged.name,
      merged.city,
      merged.parentVenueId,
      id,
    );

    await this.save(merged);
    return this.getDetailOrFail(id);
  }

  async deactivate(id: number): Promise<VenueResponseDto> {
    const venue = await this.getOrFail(id);
    if (venue.active) {
      const { activeSubVenues } = await this.repository.countDependencies(id);
      if (activeSubVenues > 0) {
        throw new ApplicationException(
          ErrorCase.INVALID_STATE,
          `No se puede desactivar el escenario "${venue.name}": tiene ${activeSubVenues} ${this.plural(activeSubVenues, 'sub-escenario activo', 'sub-escenarios activos')}. Desactive primero sus sub-escenarios.`,
        );
      }
      venue.active = false;
      await this.save(venue);
    }
    return this.getDetailOrFail(id);
  }

  async activate(id: number): Promise<VenueResponseDto> {
    const venue = await this.getOrFail(id);
    if (!venue.active) {
      if (venue.parentVenueId !== null) {
        const parent = await this.repository.findById(venue.parentVenueId);
        if (parent && !parent.active) {
          throw new ApplicationException(
            ErrorCase.INVALID_STATE,
            `No se puede activar el escenario "${venue.name}": su escenario padre "${parent.name}" está inactivo. Active primero el escenario padre.`,
          );
        }
      }
      venue.active = true;
      await this.save(venue);
    }
    return this.getDetailOrFail(id);
  }

  async remove(id: number): Promise<void> {
    const entity = await this.getOrFail(id);
    const dependencies = await this.repository.countDependencies(id);
    const blockingReasons = this.formatBlockingDependencies(dependencies);

    if (blockingReasons.length > 0) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se puede eliminar el escenario "${entity.name}" porque tiene ${blockingReasons.join(', ')}. Puede desactivarlo en su lugar.`,
      );
    }

    try {
      await this.repository.remove(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  private async ensureNameAvailable(
    name: string,
    city: string,
    parentVenueId: number | null,
    excludeId?: number,
  ): Promise<void> {
    const exists = await this.repository.existsByNameAndCity(
      name,
      city,
      parentVenueId,
      excludeId,
    );
    if (exists) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        `Ya existe un escenario llamado "${name}" en ${city}`,
      );
    }
  }

  // Same rule as Sport: a venue cannot be its own parent nor create a
  // cycle (A parent of B and B parent of A) -> 400. A new parent must be active.
  private async assertValidParent(
    parentVenueId: number | undefined | null,
    venueId: number | undefined,
    currentParentId: number | null | undefined,
  ): Promise<void> {
    if (parentVenueId === undefined || parentVenueId === null) return;
    if (venueId !== undefined && parentVenueId === venueId) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'Un escenario no puede ser su propio escenario padre',
      );
    }
    const parent = await this.repository.findById(parentVenueId);
    if (!parent) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe el escenario padre con id ${parentVenueId}`,
      );
    }
    if (parentVenueId !== currentParentId && !parent.active) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El escenario padre ${parentVenueId} está inactivo`,
      );
    }
    let ancestorId = parent.parentVenueId;
    const visited = new Set<number>();
    while (venueId !== undefined && ancestorId !== null) {
      if (ancestorId === venueId) {
        throw new ApplicationException(
          ErrorCase.INVALID_OPERATION,
          'El escenario padre indicado genera un ciclo en la jerarquía de escenarios',
        );
      }
      if (visited.has(ancestorId)) break;
      visited.add(ancestorId);
      const ancestor = await this.repository.findById(ancestorId);
      ancestorId = ancestor ? ancestor.parentVenueId : null;
    }
  }

  private formatBlockingDependencies(deps: VenueDependencies): string[] {
    const reasons: string[] = [];
    if (deps.subVenues > 0) {
      reasons.push(
        `${deps.subVenues} ${this.plural(deps.subVenues, 'sub-escenario asociado', 'sub-escenarios asociados')}`,
      );
    }
    if (deps.tournaments > 0) {
      reasons.push(
        `${deps.tournaments} ${this.plural(deps.tournaments, 'torneo asociado', 'torneos asociados')}`,
      );
    }
    if (deps.matches > 0) {
      reasons.push(
        `${deps.matches} ${this.plural(deps.matches, 'partido asociado', 'partidos asociados')}`,
      );
    }
    if (deps.seatingZones > 0) {
      reasons.push(
        `${deps.seatingZones} ${this.plural(deps.seatingZones, 'localidad asociada', 'localidades asociadas')}`,
      );
    }
    return reasons;
  }

  private plural(count: number, singular: string, plural: string): string {
    return count === 1 ? singular : plural;
  }

  private async getOrFail(id: number): Promise<Venue> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe el escenario con id ${id}`,
      );
    }
    return entity;
  }

  private async getDetailOrFail(id: number): Promise<VenueResponseDto> {
    const detail = await this.repository.findDetail(id);
    if (!detail) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe el escenario con id ${id}`,
      );
    }
    return this.mapper.toResponseDto(detail);
  }

  private async save(entity: Venue): Promise<Venue> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }
}
