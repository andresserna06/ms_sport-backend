import { BetStatus } from '../entities/bet-status.enum';
import { BetTypeOrmRepository } from './bet.typeorm.repository';

describe('BetTypeOrmRepository', () => {
  let orm: {
    find: jest.Mock;
    findOne: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
  };
  let repository: BetTypeOrmRepository;

  beforeEach(() => {
    orm = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
    };
    repository = new BetTypeOrmRepository(orm as never);
  });

  // TypeORM rejects undefined values in a where condition.
  it('only puts the defined filters in the where condition', async () => {
    await repository.findAll({
      matchId: 20,
      fanId: undefined,
      status: undefined,
    });
    expect(orm.find.mock.calls[0][0].where).toEqual({ matchId: 20 });

    await repository.findAll({ fanId: 5, status: BetStatus.WON });
    expect(orm.find.mock.calls[1][0].where).toEqual({
      fanId: 5,
      status: BetStatus.WON,
    });
  });

  it('settles only a PENDING bet (conditional update, C25)', async () => {
    orm.update.mockResolvedValue({ affected: 0 });
    const settledAt = new Date();
    await expect(
      repository.settleIfPending(1, {
        status: BetStatus.WON,
        payoutAmount: 10,
        settledAt,
      }),
    ).resolves.toBe(false);
    expect(orm.update).toHaveBeenCalledWith(
      { id: 1, status: BetStatus.PENDING },
      { status: BetStatus.WON, payoutAmount: 10, settledAt },
    );
  });
});
