import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { Fan } from '../../fans/entities/fan.entity';
import { Match } from '../../matches/entities/match.entity';
import { FanPaymentMethod } from '../../fan-payment-methods/entities/fan-payment-method.entity';
import { BetSelection } from './bet-selection.enum';
import { BetStatus } from './bet-status.enum';

@Entity('bets')
@Index('IDX_bets_fan_id', ['fanId'])
@Index('IDX_bets_match_id', ['matchId'])
@Index('IDX_bets_fan_payment_method_id', ['fanPaymentMethodId'])
@Index('IDX_bets_match_id_status', ['matchId', 'status'])
export class Bet {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'int', name: 'fan_id' })
  fanId!: number;

  @Column({ type: 'int', name: 'match_id' })
  matchId!: number;

  @Column({ type: 'int', name: 'fan_payment_method_id' })
  fanPaymentMethodId!: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    name: 'amount',
    transformer: decimalTransformer,
  })
  amount!: number;

  @Column({ type: 'enum', enum: BetSelection, name: 'selection' })
  selection!: BetSelection;

  // Copied from the match odds when the bet is placed; never updated (C11, C24).
  @Column({
    type: 'decimal',
    precision: 6,
    scale: 2,
    name: 'odds',
    transformer: decimalTransformer,
  })
  odds!: number;

  @Column({
    type: 'enum',
    enum: BetStatus,
    name: 'status',
    default: BetStatus.PENDING,
  })
  status!: BetStatus;

  // Paid (WON), zero (LOST) or refunded (VOID) value; null until settled.
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    name: 'payout_amount',
    nullable: true,
    transformer: decimalTransformer,
  })
  payoutAmount!: number | null;

  @CreateDateColumn({ name: 'placed_at' })
  placedAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', precision: 6 })
  updatedAt!: Date;

  @Column({
    type: 'datetime',
    precision: 6,
    name: 'cancelled_at',
    nullable: true,
  })
  cancelledAt!: Date | null;

  @Column({
    type: 'datetime',
    precision: 6,
    name: 'settled_at',
    nullable: true,
  })
  settledAt!: Date | null;

  @ManyToOne(() => Fan, (fan) => fan.bets, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({ name: 'fan_id', foreignKeyConstraintName: 'FK_bets_fan' })
  fan!: Relation<Fan>;

  @ManyToOne(() => Match, (match) => match.bets, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({ name: 'match_id', foreignKeyConstraintName: 'FK_bets_match' })
  match!: Relation<Match>;

  @ManyToOne(
    () => FanPaymentMethod,
    (fanPaymentMethod) => fanPaymentMethod.bets,
    { nullable: false, onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
  )
  @JoinColumn({
    name: 'fan_payment_method_id',
    foreignKeyConstraintName: 'FK_bets_fan_payment_method',
  })
  fanPaymentMethod!: Relation<FanPaymentMethod>;
}
