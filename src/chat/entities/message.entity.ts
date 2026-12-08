import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Conversation } from './conversation.entity';

export const MESSAGE_CONTENT_MAX_LENGTH = 1000;

// Text message of a conversation. `sentAt` is assigned by the server.
@Entity('messages')
@Index('IDX_messages_conversation_sent_at', ['conversationId', 'sentAt'])
export class Message {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'int', name: 'conversation_id' })
  conversationId!: number;

  @Column({ type: 'int', name: 'sender_user_id' })
  senderUserId!: number;

  @Column({
    type: 'varchar',
    length: MESSAGE_CONTENT_MAX_LENGTH,
    name: 'content',
  })
  content!: string;

  @Column({ type: 'datetime', precision: 6, name: 'sent_at' })
  sentAt!: Date;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'conversation_id',
    foreignKeyConstraintName: 'FK_messages_conversation',
  })
  conversation!: Relation<Conversation>;
}
