export class BoardTeamDto {
  id!: number;
  name!: string;
  city!: string;
  logo!: string | null;
}

export class BoardSportDto {
  id!: number;
  name!: string;
}

export class BoardVenueDto {
  id!: number;
  name!: string;
  city!: string;
}

export class BoardMatchDto {
  id!: number;
  status!: string;
  scheduledAt!: string;
  homeScore!: number | null;
  awayScore!: number | null;
  homeTeam!: BoardTeamDto | null;
  awayTeam!: BoardTeamDto | null;
  sport!: BoardSportDto | null;
  venue!: BoardVenueDto | null;
}

export class BoardBallDto {
  id!: number;
  serialNumber!: string;
  matchId!: number;
  x!: number | null;
  y!: number | null;
  recordedAt!: string | null;
}

export class BoardPlayerDto {
  id!: number;
  userId!: number;
  document!: string;
  position!: string | null;
  jerseyNumber!: number | null;
  teamId!: number;
  teamSide!: 'HOME' | 'AWAY';
  x!: number | null;
  y!: number | null;
  recordedAt!: string | null;
}

export class MatchBoardResponseDto {
  match!: BoardMatchDto;
  ball!: BoardBallDto | null;
  players!: BoardPlayerDto[];
}
