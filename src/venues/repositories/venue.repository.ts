import { Venue } from '../entities/venue.entity';

export const VENUES_REPOSITORY = Symbol('VENUES_REPOSITORY');

export interface VenueFilter {
  active?: boolean;
  name?: string;
  city?: string;
  parentVenueId?: number;
}

export interface VenueDependencies {
  subVenues: number;
  activeSubVenues: number;
  tournaments: number;
  matches: number;
  seatingZones: number;
}

export interface VenueRepository {
  findAll(filter?: VenueFilter): Promise<Venue[]>;
  findById(id: number): Promise<Venue | null>;
  findDetail(id: number): Promise<Venue | null>;
  findSubVenues(parentVenueId: number, active?: boolean): Promise<Venue[]>;
  existsByNameAndCity(
    name: string,
    city: string,
    parentVenueId: number | null,
    excludeId?: number,
  ): Promise<boolean>;
  countDependencies(id: number): Promise<VenueDependencies>;
  // Throws DuplicateRecordError or MissingReferenceError (see common/persistence).
  save(entity: Venue): Promise<Venue>;
  // Throws RecordInUseError when another record still references it.
  remove(entity: Venue): Promise<void>;
}
