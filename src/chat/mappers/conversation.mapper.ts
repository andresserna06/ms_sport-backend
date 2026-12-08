import { Injectable } from '@nestjs/common';
import { ConversationResponseDto } from '../dtos/conversation-response.dto';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import type { ChatProfile } from '../ports/chat-participant-profiles.port';
import type { ChatUserSummary } from '../ports/chat-user-directory.port';
import { MessageMapper } from './message.mapper';

@Injectable()
export class ConversationMapper {
  constructor(private readonly messageMapper: MessageMapper) {}

  // Stores the pair ordered (userOneId < userTwoId), as the unique index expects.
  toEntity(firstUserId: number, secondUserId: number): Conversation {
    const entity = new Conversation();
    entity.userOneId = Math.min(firstUserId, secondUserId);
    entity.userTwoId = Math.max(firstUserId, secondUserId);
    entity.lastMessageAt = null;
    return entity;
  }

  otherParticipantId(entity: Conversation, currentUserId: number): number {
    return entity.userOneId === currentUserId
      ? entity.userTwoId
      : entity.userOneId;
  }

  toResponseDto(
    entity: Conversation,
    currentUserId: number,
    participant: ChatUserSummary | undefined,
    profiles: ChatProfile[],
    lastMessage: Message | undefined,
  ): ConversationResponseDto {
    return {
      id: entity.id,
      participant: {
        userId: this.otherParticipantId(entity, currentUserId),
        name: participant?.name ?? null,
        email: participant?.email ?? null,
        photo: participant?.photo ?? null,
        profiles,
      },
      lastMessage: lastMessage
        ? this.messageMapper.toResponseDto(lastMessage)
        : null,
      createdAt: entity.createdAt,
      lastMessageAt: entity.lastMessageAt,
    };
  }
}
