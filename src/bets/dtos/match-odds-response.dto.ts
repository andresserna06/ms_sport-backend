import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { toBoolean } from '../../common/transformers/query-transformers';
import { MatchStatus } from '../../matches/entities/match.entity';

export class MatchOddsTeamDto {
  id!: number;
  name!: string;
}

export class MatchOddsResponseDto {
  matchId!: number;
  homeTeam!: MatchOddsTeamDto | null;
  awayTeam!: MatchOddsTeamDto | null;
  scheduledAt!: Date;
  matchStatus!: MatchStatus;
  homeWinOdds!: number;
  drawOdds!: number | null;
  awayWinOdds!: number;
  // Flag set by the admin.
  bettingOpen!: boolean;
  // true only when bets are accepted right now (flag + match not started).
  acceptingBets!: boolean;
  updatedAt!: Date;
}

export class ListMatchOddsQueryDto {
  // open=true: only matches accepting bets right now (C3).
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'El filtro open debe ser true o false' })
  open?: boolean;
}
