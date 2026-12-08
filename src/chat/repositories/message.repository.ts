import { Message } from '../entities/message.entity';

export const MESSAGE_REPOSITORY = Symbol('MESSAGE_REPOSITORY');

export interface MessageRepository {
  // Messages of the conversation in the order they were sent (oldest first).
  findByConversationId(conversationId: number): Promise<Message[]>;
  // Last message of each conversation, keyed by conversation id.
  findLastByConversationIds(
    conversationIds: number[],
  ): Promise<Map<number, Message>>;
  // Saves the message and updates the conversation's lastMessageAt in a
  // single transaction.
  saveAndTouchConversation(message: Message): Promise<Message>;
}
