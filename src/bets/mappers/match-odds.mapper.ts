import { Injectable } from '@nestjs/common';
import { MatchOddsResponseDto } from '../dtos/match-odds-response.dto';
import { SetMatchOddsDto } from '../dtos/set-match-odds.dto';
import { MatchOdds } from '../entities/match-odds.entity';

// Expects the odds loaded with match (teams), as the repository does.
@Injectable()
export class MatchOddsMapper {
  toEntity(matchId: number, dto: SetMatchOddsDto): MatchOdds {
    const entity = new MatchOdds();
    entity.matchId = matchId;
    entity.bettingOpen = false;
    return this.applyOdds(entity, dto);
  }

  applyOdds(entity: MatchOdds, dto: SetMatchOddsDto): MatchOdds {
    entity.homeWinOdds = dto.homeWinOdds;
    entity.drawOdds = dto.drawOdds ?? null;
    entity.awayWinOdds = dto.awayWinOdds;
    return entity;
  }

  toResponseDto(
    entity: MatchOdds,
    acceptingBets: boolean,
  ): MatchOddsResponseDto {
    const match = entity.match;
    return {
      matchId: entity.matchId,
      homeTeam: match?.homeTeam
        ? { id: match.homeTeam.id, name: match.homeTeam.name }
        : null,
      awayTeam: match?.awayTeam
        ? { id: match.awayTeam.id, name: match.awayTeam.name }
        : null,
      scheduledAt: match!.scheduledAt,
      matchStatus: match!.status,
      homeWinOdds: entity.homeWinOdds,
      drawOdds: entity.drawOdds ?? null,
      awayWinOdds: entity.awayWinOdds,
      bettingOpen: entity.bettingOpen,
      acceptingBets,
      updatedAt: entity.updatedAt,
    };
  }
}
