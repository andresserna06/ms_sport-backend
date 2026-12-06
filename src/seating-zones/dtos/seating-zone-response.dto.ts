export class SeatingZoneResponseDto {
  id!: number;
  venueId!: number;
  name!: string;
  capacity!: number | null;
  price!: number;
  active!: boolean;
}
