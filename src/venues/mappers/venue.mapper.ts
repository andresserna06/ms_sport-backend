import { Injectable } from '@nestjs/common';
import { CreateVenueDto } from '../dtos/create-venue.dto';
import { UpdateVenueDto } from '../dtos/update-venue.dto';
import { VenueResponseDto } from '../dtos/venue-response.dto';
import { Venue } from '../entities/venue.entity';

export type VenueWithDetails = Venue & { subVenuesCount?: number };

// Strings arrive already trimmed: the DTO does it (class-transformer).
@Injectable()
export class VenueMapper {
  toEntity(dto: CreateVenueDto): Venue {
    const entity = new Venue();
    entity.name = dto.name;
    entity.city = dto.city;
    entity.address = dto.address ?? null;
    entity.capacity = dto.capacity ?? null;
    entity.active = dto.active ?? true;
    entity.parentVenueId = dto.parentVenueId ?? null;
    return entity;
  }

  // PUT replaces every editable field.
  replaceEntity(entity: Venue, dto: UpdateVenueDto): Venue {
    entity.name = dto.name;
    entity.city = dto.city;
    entity.address = dto.address ?? null;
    entity.capacity = dto.capacity ?? null;
    entity.active = dto.active ?? entity.active;
    entity.parentVenueId = dto.parentVenueId ?? null;
    return entity;
  }

  toResponseDto(entity: VenueWithDetails): VenueResponseDto {
    return {
      id: entity.id,
      name: entity.name,
      city: entity.city,
      address: entity.address,
      capacity: entity.capacity,
      active: entity.active,
      parentVenueId: entity.parentVenueId,
      parentVenue: entity.parentVenue
        ? { id: entity.parentVenue.id, name: entity.parentVenue.name }
        : null,
      subVenuesCount: entity.subVenuesCount ?? entity.subVenues?.length ?? 0,
    };
  }

  toResponseDtoList(entities: VenueWithDetails[]): VenueResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
