import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { Match } from '../../matches/entities/match.entity';

// Odds set by the sports admin for one match, and whether it accepts bets
// (HU-GC-11 P2/P3). Lives in the bets module so the matches table is untouched.
// Changing the odds never changes bets already placed: each bet copies its odds.
@Entity('match_odds')
export class MatchOdds {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'int', name: 'match_id', unique: true })
  matchId!: number;

  @Column({
    type: 'decimal',
    precision: 6,
    scale: 2,
    name: 'home_win_odds',
    transformer: decimalTransformer,
  })
  homeWinOdds!: number;

  // null: a draw cannot be bet on (e.g. knockout matches).
  @Column({
    type: 'decimal',
    precision: 6,
    scale: 2,
    name: 'draw_odds',
    nullable: true,
    transformer: decimalTransformer,
  })
  drawOdds!: number | null;

  @Column({
    type: 'decimal',
    precision: 6,
    scale: 2,
    name: 'away_win_odds',
    transformer: decimalTransformer,
  })
  awayWinOdds!: number;

  @Column({ type: 'boolean', name: 'betting_open', default: false })
  bettingOpen!: boolean;

  @CreateDateColumn({ name: 'created_at', precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', precision: 6 })
  updatedAt!: Date;

  @OneToOne(() => Match, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'match_id',
    foreignKeyConstraintName: 'FK_match_odds_match',
  })
  match?: Relation<Match>;
}
