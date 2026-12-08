import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { translateDatabaseError } from '../../common/persistence/database-errors';
import { Conversation } from '../entities/conversation.entity';
import { ConversationRepository } from './conversation.repository';

@Injectable()
export class ConversationTypeOrmRepository implements ConversationRepository {
  constructor(
    @InjectRepository(Conversation)
    private readonly orm: Repository<Conversation>,
  ) {}

  findById(id: number): Promise<Conversation | null> {
    return this.orm.findOne({ where: { id } });
  }

  findByUsers(
    userOneId: number,
    userTwoId: number,
  ): Promise<Conversation | null> {
    return this.orm.findOne({ where: { userOneId, userTwoId } });
  }

  findByParticipant(userId: number): Promise<Conversation[]> {
    // Conversations without messages are ordered by their creation date.
    return this.orm
      .createQueryBuilder('conversation')
      .addSelect(
        'COALESCE(conversation.last_message_at, conversation.created_at)',
        'activity_at',
      )
      .where('conversation.userOneId = :userId', { userId })
      .orWhere('conversation.userTwoId = :userId', { userId })
      .orderBy('activity_at', 'DESC')
      .addOrderBy('conversation.id', 'DESC')
      .getMany();
  }

  async save(entity: Conversation): Promise<Conversation> {
    try {
      return await this.orm.save(entity);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }
}
