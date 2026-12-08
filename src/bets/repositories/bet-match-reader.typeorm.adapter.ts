import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Match } from '../../matches/entities/match.entity';
import { BetMatchReader } from './bet-match-reader.port';

@Injectable()
export class BetMatchReaderTypeOrmAdapter implements BetMatchReader {
  constructor(
    @InjectRepository(Match) private readonly orm: Repository<Match>,
  ) {}

  findById(matchId: number): Promise<Match | null> {
    return this.orm.findOne({
      where: { id: matchId },
      relations: { homeTeam: true, awayTeam: true },
    });
  }
}
