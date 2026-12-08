import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsRelations, FindOptionsWhere, Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { Bet } from '../entities/bet.entity';
import { BetStatus } from '../entities/bet-status.enum';
import { BetFilters, BetRepository, BetSettlement } from './bet.repository';

const RELATIONS: FindOptionsRelations<Bet> = {
  fan: true,
  match: { homeTeam: true, awayTeam: true },
  fanPaymentMethod: { paymentMethod: true },
};

@Injectable()
export class BetTypeOrmRepository implements BetRepository {
  constructor(@InjectRepository(Bet) private readonly orm: Repository<Bet>) {}

  findAll(filters: BetFilters): Promise<Bet[]> {
    // TypeORM rejects undefined values in a where: only defined filters go in.
    const where: FindOptionsWhere<Bet> = {};
    if (filters.fanId !== undefined) where.fanId = filters.fanId;
    if (filters.matchId !== undefined) where.matchId = filters.matchId;
    if (filters.status !== undefined) where.status = filters.status;
    return this.orm.find({
      where,
      relations: RELATIONS,
      order: { placedAt: 'DESC', id: 'DESC' },
    });
  }

  findById(id: number): Promise<Bet | null> {
    return this.orm.findOne({ where: { id }, relations: RELATIONS });
  }

  async save(entity: Bet): Promise<Bet> {
    try {
      const saved = await this.orm.save(entity);
      return (await this.findById(saved.id)) ?? saved;
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  async settleIfPending(
    id: number,
    settlement: BetSettlement,
  ): Promise<boolean> {
    const result = await this.orm.update(
      { id, status: BetStatus.PENDING },
      {
        status: settlement.status,
        payoutAmount: settlement.payoutAmount,
        settledAt: settlement.settledAt,
      },
    );
    return (result.affected ?? 0) > 0;
  }
}
