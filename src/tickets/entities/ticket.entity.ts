import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { Fan } from '../../fans/entities/fan.entity';
import { FanPaymentMethod } from '../../fan-payment-methods/entities/fan-payment-method.entity';
import { Match } from '../../matches/entities/match.entity';
import { SeatingZone } from '../../seating-zones/entities/seating-zone.entity';
import { TicketStatus } from './ticket-status.enum';

@Entity('tickets')
@Index('IDX_tickets_fan_id', ['fanId'])
@Index('IDX_tickets_match_id', ['matchId'])
@Index('IDX_tickets_seating_zone_id', ['seatingZoneId'])
@Index('IDX_tickets_fan_payment_method_id', ['fanPaymentMethodId'])
@Index('UQ_tickets_payment_reference', ['paymentReference'], { unique: true })
export class Ticket {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'int', name: 'fan_id' })
  fanId!: number;

  @Column({ type: 'int', name: 'match_id' })
  matchId!: number;

  @Column({ type: 'int', name: 'seating_zone_id' })
  seatingZoneId!: number;

  @Column({ type: 'int', name: 'fan_payment_method_id', nullable: true })
  fanPaymentMethodId!: number | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    name: 'price',
    transformer: decimalTransformer,
  })
  price!: number;

  @Column({ type: 'enum', enum: TicketStatus, default: TicketStatus.PENDING })
  status!: TicketStatus;

  @Column({ type: 'varchar', length: 30, name: 'payment_gateway', nullable: true })
  paymentGateway!: string | null;

  @Column({ type: 'varchar', length: 100, name: 'payment_reference', nullable: true })
  paymentReference!: string | null;

  @Column({ type: 'datetime', name: 'paid_at', nullable: true })
  paidAt!: Date | null;

  @Column({ type: 'varchar', length: 50, name: 'payment_response_code', nullable: true })
  paymentResponseCode!: string | null;

  @Column({ type: 'varchar', length: 50, name: 'epayco_ref_payco', nullable: true })
  epaycoRefPayco!: string | null;

  @Column({ type: 'varchar', length: 100, name: 'payment_transaction_id', nullable: true })
  paymentTransactionId!: string | null;

  @Column({ type: 'boolean', name: 'payment_confirmed_by_epayco', default: false })
  paymentConfirmedByEpayco!: boolean;

  @Column({ type: 'datetime', name: 'payment_confirmed_at', nullable: true })
  paymentConfirmedAt!: Date | null;

  @CreateDateColumn({ name: 'purchased_at' })
  purchasedAt!: Date;

  @ManyToOne(() => Fan, (fan) => fan.tickets, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({ name: 'fan_id', foreignKeyConstraintName: 'FK_tickets_fan' })
  fan!: Relation<Fan>;

  @ManyToOne(() => Match, (match) => match.tickets, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'match_id',
    foreignKeyConstraintName: 'FK_tickets_match',
  })
  match!: Relation<Match>;

  @ManyToOne(() => SeatingZone, (seatingZone) => seatingZone.tickets, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'seating_zone_id',
    foreignKeyConstraintName: 'FK_tickets_seating_zone',
  })
  seatingZone!: Relation<SeatingZone>;

  @ManyToOne(() => FanPaymentMethod, {
    nullable: true,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'fan_payment_method_id',
    foreignKeyConstraintName: 'FK_tickets_fan_payment_method',
  })
  fanPaymentMethod?: Relation<FanPaymentMethod | null>;
}
