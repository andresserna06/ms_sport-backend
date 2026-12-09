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
@Index('UQ_bets_payment_reference', ['paymentReference'], { unique: true })
@Index('UQ_bets_adjustment_reference', ['adjustmentReference'], {
  unique: true,
})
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

  // ---- Payment through the gateway (ePayco or fake) ----

  // E-mail of the fan when the bet was placed: the gateway confirmation has no
  // token, and the "bet placed" notice is sent when the payment is approved.
  @Column({ type: 'varchar', length: 255, name: 'fan_email', nullable: true })
  fanEmail!: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    name: 'payment_gateway',
    nullable: true,
  })
  paymentGateway!: string | null;

  // Reference of the payment of the bet amount (BET-<id>-<timestamp>).
  @Column({
    type: 'varchar',
    length: 100,
    name: 'payment_reference',
    nullable: true,
  })
  paymentReference!: string | null;

  @Column({
    type: 'varchar',
    length: 100,
    name: 'epayco_ref_payco',
    nullable: true,
  })
  epaycoRefPayco!: string | null;

  @Column({
    type: 'varchar',
    length: 100,
    name: 'payment_transaction_id',
    nullable: true,
  })
  paymentTransactionId!: string | null;

  // Null while the bet amount has not been paid (and for bets placed before
  // payments existed).
  @Column({ type: 'datetime', precision: 6, name: 'paid_at', nullable: true })
  paidAt!: Date | null;

  // Raising the amount of a paid bet: the new amount waits here until the
  // difference is paid; the bet keeps playing with the current amount.
  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    name: 'pending_amount',
    nullable: true,
    transformer: decimalTransformer,
  })
  pendingAmount!: number | null;

  @Column({
    type: 'int',
    name: 'pending_fan_payment_method_id',
    nullable: true,
  })
  pendingFanPaymentMethodId!: number | null;

  @Column({
    type: 'varchar',
    length: 100,
    name: 'adjustment_reference',
    nullable: true,
  })
  adjustmentReference!: string | null;

  // Registered refunds (amount lowered, cancelled after paying, or a raise
  // paid after the match started). No real transfer is made.
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    name: 'refunded_amount',
    default: 0,
    transformer: decimalTransformer,
  })
  refundedAmount!: number;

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
