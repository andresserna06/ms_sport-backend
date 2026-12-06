import { Inject, Injectable } from '@nestjs/common';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { VenuesService } from '../../venues/services/venues.service';
import { CreateSeatingZoneDto } from '../dtos/create-seating-zone.dto';
import { SeatingZoneResponseDto } from '../dtos/seating-zone-response.dto';
import { UpdateSeatingZoneDto } from '../dtos/update-seating-zone.dto';
import { SeatingZone } from '../entities/seating-zone.entity';
import { SeatingZoneMapper } from '../mappers/seating-zone.mapper';
import {
  SEATING_ZONES_REPOSITORY,
  type SeatingZoneRepository,
} from '../repositories/seating-zone.repository';

export interface SeatingZoneQuery {
  venueId?: number;
  active?: boolean;
  all?: boolean;
}

const MESSAGES: PersistenceMessages = {
  singular: 'la localidad',
  duplicate: 'Ya existe una localidad con ese nombre en el escenario',
  references: {
    FK_seating_zones_venue: 'el escenario',
  },
};

@Injectable()
export class SeatingZonesService {
  constructor(
    @Inject(SEATING_ZONES_REPOSITORY)
    private readonly repository: SeatingZoneRepository,
    private readonly mapper: SeatingZoneMapper,
    private readonly venuesService: VenuesService,
  ) {}

  async create(dto: CreateSeatingZoneDto): Promise<SeatingZoneResponseDto> {
    await this.venuesService.findOne(dto.venueId);
    const saved = await this.save(this.mapper.toEntity(dto));
    return this.mapper.toResponseDto(saved);
  }

  async findAll(query: SeatingZoneQuery = {}): Promise<SeatingZoneResponseDto[]> {
    if (query.venueId !== undefined) {
      await this.venuesService.findOne(query.venueId);
    }
    const active = query.all ? undefined : (query.active ?? true);
    return this.mapper.toResponseDtoList(
      await this.repository.findAll({ venueId: query.venueId, active }),
    );
  }

  async findByVenue(venueId: number, query: SeatingZoneQuery = {}): Promise<SeatingZoneResponseDto[]> {
    await this.venuesService.findOne(venueId);
    const active = query.all ? undefined : (query.active ?? true);
    return this.mapper.toResponseDtoList(
      await this.repository.findAll({ venueId, active }),
    );
  }

  async findOne(id: number): Promise<SeatingZoneResponseDto> {
    return this.mapper.toResponseDto(await this.getOrFail(id));
  }

  async update(
    id: number,
    dto: UpdateSeatingZoneDto,
  ): Promise<SeatingZoneResponseDto> {
    const entity = await this.getOrFail(id);
    if (dto.venueId !== entity.venueId) {
      await this.venuesService.findOne(dto.venueId);
    }
    const saved = await this.save(this.mapper.replaceEntity(entity, dto));
    return this.mapper.toResponseDto(saved);
  }

  async activate(id: number): Promise<SeatingZoneResponseDto> {
    const entity = await this.getOrFail(id);
    if (entity.active) return this.mapper.toResponseDto(entity);
    entity.active = true;
    return this.mapper.toResponseDto(await this.save(entity));
  }

  async deactivate(id: number): Promise<SeatingZoneResponseDto> {
    const entity = await this.getOrFail(id);
    if (!entity.active) return this.mapper.toResponseDto(entity);
    entity.active = false;
    return this.mapper.toResponseDto(await this.save(entity));
  }

  async remove(id: number): Promise<void> {
    const entity = await this.getOrFail(id);
    const tickets = await this.repository.countTickets(id);
    if (tickets > 0) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `No se puede eliminar la localidad ${id} porque tiene boletos asociados`,
      );
    }
    try {
      await this.repository.remove(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  private async getOrFail(id: number): Promise<SeatingZone> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la localidad con id ${id}`,
      );
    }
    return entity;
  }

  private async save(entity: SeatingZone): Promise<SeatingZone> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }
}
