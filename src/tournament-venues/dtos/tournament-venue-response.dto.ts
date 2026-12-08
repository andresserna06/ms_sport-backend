export class TournamentVenueTournamentDto {
  id!: number;
  name!: string;
  startDate!: string;
  status!: string;
  active!: boolean;
}

export class TournamentVenueVenueDto {
  id!: number;
  name!: string;
  city!: string;
  address!: string | null;
  capacity!: number | null;
  active!: boolean;
  parentVenueId!: number | null;
}

export class TournamentVenueResponseDto {
  id!: number;
  tournamentId!: number;
  venueId!: number;
  tournament?: TournamentVenueTournamentDto;
  venue?: TournamentVenueVenueDto;
}
