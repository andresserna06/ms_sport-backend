import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Message } from './message.entity';

// Private conversation between exactly two ms_security users (HU-GH-01).
// The ids are stored ordered (userOneId < userTwoId) so A->B and B->A are the
// same row, and the unique index guarantees a single conversation per pair.
// Users live in ms_security: there is no FK to another database (same as Fan.userId).
@Entity('conversations')
@Index('UQ_conversations_users', ['userOneId', 'userTwoId'], { unique: true })
@Index('IDX_conversations_user_two_id', ['userTwoId'])
export class Conversation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'int', name: 'user_one_id' })
  userOneId!: number;

  @Column({ type: 'int', name: 'user_two_id' })
  userTwoId!: number;

  @CreateDateColumn({ name: 'created_at', precision: 6 })
  createdAt!: Date;

  @Column({
    type: 'datetime',
    precision: 6,
    name: 'last_message_at',
    nullable: true,
  })
  lastMessageAt!: Date | null;

  @OneToMany(() => Message, (message) => message.conversation)
  messages?: Relation<Message[]>;
}
