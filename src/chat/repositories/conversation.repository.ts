import { Conversation } from '../entities/conversation.entity';

export const CONVERSATION_REPOSITORY = Symbol('CONVERSATION_REPOSITORY');

export interface ConversationRepository {
  findById(id: number): Promise<Conversation | null>;
  // The ids must already be ordered (userOneId < userTwoId).
  findByUsers(
    userOneId: number,
    userTwoId: number,
  ): Promise<Conversation | null>;
  // Conversations where the user participates, most recent activity first.
  findByParticipant(userId: number): Promise<Conversation[]>;
  // Throws DuplicateRecordError when the pair already has a conversation.
  save(entity: Conversation): Promise<Conversation>;
}
