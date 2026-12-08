import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsRelations, Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { MatchOdds } from '../entities/match-odds.entity';
import { MatchOddsRepository } from './match-odds.repository';

const RELATIONS: FindOptionsRelations<MatchOdds> = {
  match: { homeTeam: true, awayTeam: true },
};

@Injectable()
export class MatchOddsTypeOrmRepository implements MatchOddsRepository {
  constructor(
    @InjectRepository(MatchOdds) private readonly orm: Repository<MatchOdds>,
  ) {}

  findByMatchId(matchId: number): Promise<MatchOdds | null> {
    return this.orm.findOne({ where: { matchId }, relations: RELATIONS });
  }

  findAll(): Promise<MatchOdds[]> {
    return this.orm.find({
      relations: RELATIONS,
      order: { match: { scheduledAt: 'ASC' }, id: 'ASC' },
    });
  }

  async save(entity: MatchOdds): Promise<MatchOdds> {
    try {
      const saved = await this.orm.save(entity);
      return (await this.findByMatchId(saved.matchId)) ?? saved;
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }
}
