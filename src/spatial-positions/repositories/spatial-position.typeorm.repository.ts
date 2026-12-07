import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { Match } from '../../matches/entities/match.entity';
import { PlayerContract } from '../../player-contracts/entities/player-contract.entity';
import {
  SpatialPosition,
  SpatialTargetType,
} from '../entities/spatial-position.entity';
import {
  type MatchBoardContext,
  type MatchPositionFilter,
  type SpatialPositionRepository,
} from './spatial-position.repository';

@Injectable()
export class SpatialPositionTypeOrmRepository implements SpatialPositionRepository {
  constructor(
    @InjectRepository(SpatialPosition)
    private readonly orm: Repository<SpatialPosition>,
  ) {}

  findAll(): Promise<SpatialPosition[]> {
    return this.orm.find({ order: { id: 'ASC' } });
  }

  findById(id: number): Promise<SpatialPosition | null> {
    return this.orm.findOne({ where: { id } });
  }

  findByMatchId(
    matchId: number,
    filter: MatchPositionFilter = {},
  ): Promise<SpatialPosition[]> {
    const qb = this.orm
      .createQueryBuilder('sp')
      .where('sp.matchId = :matchId', { matchId });

    if (filter.playerId !== undefined) {
      qb.andWhere('sp.playerId = :playerId', { playerId: filter.playerId });
    }
    if (filter.ballId !== undefined) {
      qb.andWhere('sp.ballId = :ballId', { ballId: filter.ballId });
    }

    return qb
      .orderBy('sp.recordedAt', 'DESC')
      .addOrderBy('sp.id', 'DESC')
      .getMany();
  }

  async findLatestByMatchId(matchId: number): Promise<SpatialPosition[]> {
    const all = await this.findByMatchId(matchId);
    const seen = new Set<string>();
    const latest: SpatialPosition[] = [];

    for (const pos of all) {
      const key =
        pos.targetType === SpatialTargetType.BALL || pos.playerId == null
          ? `BALL:${pos.ballId ?? 'none'}`
          : `PLAYER:${pos.playerId}`;
      if (!seen.has(key)) {
        seen.add(key);
        latest.push(pos);
      }
    }

    return latest;
  }

  async findMatchBoardContext(
    matchId: number,
  ): Promise<MatchBoardContext | null> {
    const match = await this.orm.manager
      .createQueryBuilder(Match, 'm')
      .leftJoinAndSelect('m.homeTeam', 'homeTeam')
      .leftJoinAndSelect('m.awayTeam', 'awayTeam')
      .leftJoinAndSelect('m.venue', 'venue')
      .leftJoinAndSelect('m.ball', 'ball')
      .leftJoinAndSelect('m.phase', 'phase')
      .leftJoinAndSelect('phase.tournament', 'tournament')
      .leftJoinAndSelect('tournament.sport', 'sport')
      .where('m.id = :matchId', { matchId })
      .getOne();

    if (!match) {
      return null;
    }

    const teamIds = [match.homeTeamId, match.awayTeamId].filter(
      (id): id is number => id != null,
    );

    const players: MatchBoardContext['players'] = [];
    if (teamIds.length > 0) {
      const contracts = await this.orm.manager
        .createQueryBuilder(PlayerContract, 'pc')
        .innerJoinAndSelect('pc.player', 'player')
        .where('pc.teamId IN (:...teamIds)', { teamIds })
        .andWhere('(pc.endDate IS NULL OR pc.endDate >= CURDATE())')
        .andWhere('player.active = :active', { active: true })
        .orderBy('pc.teamId', 'ASC')
        .addOrderBy('player.jerseyNumber', 'ASC')
        .addOrderBy('player.id', 'ASC')
        .getMany();

      const seenPlayers = new Set<number>();
      for (const contract of contracts) {
        if (seenPlayers.has(contract.playerId)) continue;
        seenPlayers.add(contract.playerId);

        players.push({
          id: contract.player.id,
          userId: contract.player.userId,
          document: contract.player.document,
          position: contract.player.position,
          jerseyNumber: contract.player.jerseyNumber,
          teamId: contract.teamId,
          teamSide: contract.teamId === match.homeTeamId ? 'HOME' : 'AWAY',
        });
      }
    }

    const sport = match.phase?.tournament?.sport;

    return {
      match: {
        id: match.id,
        status: match.status,
        scheduledAt: match.scheduledAt.toISOString(),
        homeScore: match.homeScore,
        awayScore: match.awayScore,
        homeTeam: match.homeTeam
          ? {
              id: match.homeTeam.id,
              name: match.homeTeam.name,
              city: match.homeTeam.city,
              logo: match.homeTeam.logo ?? null,
            }
          : null,
        awayTeam: match.awayTeam
          ? {
              id: match.awayTeam.id,
              name: match.awayTeam.name,
              city: match.awayTeam.city,
              logo: match.awayTeam.logo ?? null,
            }
          : null,
        sport: sport ? { id: sport.id, name: sport.name } : null,
        venue: match.venue
          ? { id: match.venue.id, name: match.venue.name, city: match.venue.city }
          : null,
      },
      homeTeamId: match.homeTeamId,
      awayTeamId: match.awayTeamId,
      ball: match.ball
        ? {
            id: match.ball.id,
            serialNumber: match.ball.serialNumber,
            matchId: match.ball.matchId,
          }
        : null,
      players,
    };
  }

  async isPlayerInMatchTeams(
    matchId: number,
    playerId: number,
  ): Promise<boolean> {
    const match = await this.orm.manager.findOne(Match, {
      where: { id: matchId },
      select: { id: true, homeTeamId: true, awayTeamId: true },
    });
    if (!match) return false;

    const teamIds = [match.homeTeamId, match.awayTeamId].filter(
      (id): id is number => id != null,
    );
    if (teamIds.length === 0) return false;

    const count = await this.orm.manager.count(PlayerContract, {
      where: {
        playerId,
        teamId: In(teamIds),
      },
    });
    return count > 0;
  }

  async save(entity: SpatialPosition): Promise<SpatialPosition> {
    try {
      return await this.orm.save(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  async saveMany(entities: SpatialPosition[]): Promise<SpatialPosition[]> {
    try {
      return await this.orm.save(entities);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  async remove(entity: SpatialPosition): Promise<void> {
    try {
      await this.orm.remove(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }
}
