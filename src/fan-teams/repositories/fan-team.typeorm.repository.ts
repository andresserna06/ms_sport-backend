import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { FanTeam } from '../entities/fan-team.entity';
import { type FanTeamFilter, FanTeamRepository } from './fan-team.repository';

@Injectable()
export class FanTeamTypeOrmRepository implements FanTeamRepository {
  constructor(
    @InjectRepository(FanTeam) private readonly orm: Repository<FanTeam>,
  ) {}

  findAll(filter: FanTeamFilter = {}): Promise<FanTeam[]> {
    return this.orm.find({
      where: {
        ...(filter.fanId !== undefined ? { fanId: filter.fanId } : {}),
        ...(filter.teamId !== undefined ? { teamId: filter.teamId } : {}),
      },
      relations: { fan: true, team: true },
      order: { id: 'ASC' },
    });
  }

  findById(id: number): Promise<FanTeam | null> {
    return this.orm.findOne({ where: { id } });
  }

  findDetail(id: number): Promise<FanTeam | null> {
    return this.orm.findOne({
      where: { id },
      relations: { fan: true, team: true },
    });
  }

  findByFanAndTeam(fanId: number, teamId: number): Promise<FanTeam | null> {
    return this.orm.findOne({ where: { fanId, teamId } });
  }

  async save(entity: FanTeam): Promise<FanTeam> {
    try {
      return await this.orm.save(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  async remove(entity: FanTeam): Promise<void> {
    try {
      await this.orm.remove(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }
}
