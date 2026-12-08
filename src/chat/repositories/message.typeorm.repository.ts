import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import { MessageRepository } from './message.repository';

@Injectable()
export class MessageTypeOrmRepository implements MessageRepository {
  constructor(
    @InjectRepository(Message) private readonly orm: Repository<Message>,
  ) {}

  findByConversationId(conversationId: number): Promise<Message[]> {
    return this.orm.find({
      where: { conversationId },
      order: { sentAt: 'ASC', id: 'ASC' },
    });
  }

  async findLastByConversationIds(
    conversationIds: number[],
  ): Promise<Map<number, Message>> {
    const result = new Map<number, Message>();
    if (conversationIds.length === 0) return result;

    // One query: the highest id of each conversation is its last message.
    const lastIds = await this.orm
      .createQueryBuilder('message')
      .select('MAX(message.id)', 'id')
      .where('message.conversationId IN (:...conversationIds)', {
        conversationIds,
      })
      .groupBy('message.conversationId')
      .getRawMany<{ id: number }>();

    if (lastIds.length === 0) return result;

    const messages = await this.orm.find({
      where: { id: In(lastIds.map((row) => Number(row.id))) },
    });
    messages.forEach((message) => result.set(message.conversationId, message));
    return result;
  }

  async saveAndTouchConversation(message: Message): Promise<Message> {
    try {
      return await this.orm.manager.transaction(async (manager) => {
        const saved = await manager.save(Message, message);
        await manager.update(
          Conversation,
          { id: saved.conversationId },
          { lastMessageAt: saved.sentAt },
        );
        return saved;
      });
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }
}
