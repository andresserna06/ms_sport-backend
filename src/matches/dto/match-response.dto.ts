import { MatchStatus } from '../entities/match.entity';

export class MatchResponseDto {
  id!: number;
  scheduledAt!: Date;
  status!: MatchStatus;
  ticketSalesEnabled!: boolean;
  homeScore!: number | null;
  awayScore!: number | null;
  homeTeamId!: number | null;
  awayTeamId!: number | null;
  venueId!: number | null;
  phaseId!: number;
}
