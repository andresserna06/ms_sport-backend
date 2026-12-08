import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { Ball } from '../../balls/entities/ball.entity';
import { Match } from '../../matches/entities/match.entity';
import { Player } from '../../players/entities/player.entity';

export enum SpatialTargetType {
  PLAYER = 'PLAYER',
  BALL = 'BALL',
}

@Entity('spatial_positions')
@Index('IDX_spatial_positions_match_id', ['matchId'])
@Index('IDX_spatial_positions_ball_id', ['ballId'])
@Index('IDX_spatial_positions_player_id', ['playerId'])
export class SpatialPosition {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'int', name: 'match_id' })
  matchId!: number;

  @Column({
    type: 'enum',
    enum: SpatialTargetType,
    name: 'target_type',
    default: SpatialTargetType.PLAYER,
  })
  targetType!: SpatialTargetType;

  @Column({ type: 'int', name: 'ball_id', nullable: true })
  ballId!: number | null;

  @Column({ type: 'int', name: 'player_id', nullable: true })
  playerId!: number | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 3,
    name: 'x',
    transformer: decimalTransformer,
  })
  x!: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 3,
    name: 'y',
    transformer: decimalTransformer,
  })
  y!: number;

  @Column({ type: 'datetime', precision: 6, name: 'recorded_at' })
  recordedAt!: Date;

  @ManyToOne(() => Match, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'match_id',
    foreignKeyConstraintName: 'FK_spatial_positions_match',
  })
  match!: Relation<Match>;

  @ManyToOne(() => Ball, (ball) => ball.spatialPositions, {
    nullable: true,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'ball_id',
    foreignKeyConstraintName: 'FK_spatial_positions_ball',
  })
  ball!: Relation<Ball | null>;

  @ManyToOne(() => Player, (player) => player.spatialPositions, {
    nullable: true,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'player_id',
    foreignKeyConstraintName: 'FK_spatial_positions_player',
  })
  player!: Relation<Player | null>;
}
