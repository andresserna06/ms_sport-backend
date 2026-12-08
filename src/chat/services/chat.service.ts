import { Inject, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../authentication/interfaces/authenticated-user.interface';
import { DuplicateRecordError } from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { ConversationResponseDto } from '../dtos/conversation-response.dto';
import { MessageResponseDto } from '../dtos/message-response.dto';
import { SendMessageDto } from '../dtos/send-message.dto';
import { StartConversationDto } from '../dtos/start-conversation.dto';
import { Conversation } from '../entities/conversation.entity';
import { ConversationMapper } from '../mappers/conversation.mapper';
import { MessageMapper } from '../mappers/message.mapper';
import {
  CHAT_PARTICIPANT_PROFILES,
  type ChatParticipantProfiles,
} from '../ports/chat-participant-profiles.port';
import {
  CHAT_USER_DIRECTORY,
  type ChatUserDirectory,
} from '../ports/chat-user-directory.port';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRepository,
} from '../repositories/conversation.repository';
import {
  MESSAGE_REPOSITORY,
  type MessageRepository,
} from '../repositories/message.repository';

export interface StartConversationResult {
  conversation: ConversationResponseDto;
  // false when the conversation already existed (C7).
  created: boolean;
}

export interface SentMessageResult {
  message: MessageResponseDto;
  // Both participants, to deliver the message in real time.
  participantIds: [number, number];
}

const RECIPIENT_NOT_AVAILABLE = 'El destinatario no está disponible';

// Business rules of HU-GH-01 (docs/specs/HU-GH-01.md, rules R2-R13).
@Injectable()
export class ChatService {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversationRepository: ConversationRepository,
    @Inject(MESSAGE_REPOSITORY)
    private readonly messageRepository: MessageRepository,
    @Inject(CHAT_USER_DIRECTORY)
    private readonly userDirectory: ChatUserDirectory,
    @Inject(CHAT_PARTICIPANT_PROFILES)
    private readonly participantProfiles: ChatParticipantProfiles,
    private readonly conversationMapper: ConversationMapper,
    private readonly messageMapper: MessageMapper,
  ) {}

  // C3, C4, C5, C6, C7. `authorizationHeader` is used to query ms_security on
  // behalf of the user.
  async startConversation(
    user: AuthenticatedUser,
    dto: StartConversationDto,
    authorizationHeader: string,
  ): Promise<StartConversationResult> {
    await this.assertCanUseChat(user.id);

    const email = dto.email.trim().toLowerCase();
    if (email === user.email.trim().toLowerCase()) {
      throw this.cannotTalkToYourself();
    }

    const recipient = await this.userDirectory.findByEmail(
      email,
      authorizationHeader,
    );
    if (!recipient || !recipient.active) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        RECIPIENT_NOT_AVAILABLE,
      );
    }
    if (recipient.id === user.id) {
      throw this.cannotTalkToYourself();
    }

    const recipientProfiles = (
      await this.participantProfiles.findActiveProfiles([recipient.id])
    ).get(recipient.id);
    if (!recipientProfiles?.length) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        RECIPIENT_NOT_AVAILABLE,
      );
    }

    const { conversation, created } = await this.findOrCreateConversation(
      user.id,
      recipient.id,
    );
    const lastMessages = await this.messageRepository.findLastByConversationIds(
      [conversation.id],
    );

    return {
      conversation: this.conversationMapper.toResponseDto(
        conversation,
        user.id,
        recipient,
        recipientProfiles,
        lastMessages.get(conversation.id),
      ),
      created,
    };
  }

  // C11: conversations of the user, most recent activity first, showing the
  // other participant's current name (read from ms_security in one call).
  async listConversations(
    user: AuthenticatedUser,
    authorizationHeader: string,
  ): Promise<ConversationResponseDto[]> {
    const conversations = await this.conversationRepository.findByParticipant(
      user.id,
    );
    if (conversations.length === 0) return [];

    const otherIds = conversations.map((conversation) =>
      this.conversationMapper.otherParticipantId(conversation, user.id),
    );
    const [summaries, profiles, lastMessages] = await Promise.all([
      this.userDirectory.findByIds([...new Set(otherIds)], authorizationHeader),
      this.participantProfiles.findActiveProfiles(otherIds),
      this.messageRepository.findLastByConversationIds(
        conversations.map((conversation) => conversation.id),
      ),
    ]);
    const summariesById = new Map(summaries.map((s) => [s.id, s]));

    return conversations.map((conversation, index) =>
      this.conversationMapper.toResponseDto(
        conversation,
        user.id,
        summariesById.get(otherIds[index]),
        profiles.get(otherIds[index]) ?? [],
        lastMessages.get(conversation.id),
      ),
    );
  }

  // C10, C12: history of a conversation, only for its participants.
  async getMessages(
    user: AuthenticatedUser,
    conversationId: number,
  ): Promise<MessageResponseDto[]> {
    await this.getConversationOfParticipant(conversationId, user.id);
    return this.messageMapper.toResponseDtoList(
      await this.messageRepository.findByConversationId(conversationId),
    );
  }

  // C8, C9, C12, C13 and R13. Called by the WebSocket gateway.
  async sendMessage(
    user: AuthenticatedUser,
    dto: SendMessageDto,
  ): Promise<SentMessageResult> {
    const content = dto.content.trim();
    if (!content) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'No se pueden enviar mensajes vacíos',
      );
    }

    const conversation = await this.getConversationOfParticipant(
      dto.conversationId,
      user.id,
    );
    const otherId = this.conversationMapper.otherParticipantId(
      conversation,
      user.id,
    );
    const otherProfiles = await this.participantProfiles.findActiveProfiles([
      otherId,
    ]);
    if (!otherProfiles.get(otherId)?.length) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        'El destinatario ya no está disponible',
      );
    }

    const saved = await this.messageRepository.saveAndTouchConversation(
      this.messageMapper.toEntity(
        conversation.id,
        user.id,
        content,
        new Date(),
      ),
    );
    return {
      message: this.messageMapper.toResponseDto(saved),
      participantIds: [conversation.userOneId, conversation.userTwoId],
    };
  }

  // R2: only users with an active fan or player profile use the chat.
  private async assertCanUseChat(userId: number): Promise<void> {
    const profiles = await this.participantProfiles.findActiveProfiles([
      userId,
    ]);
    if (!profiles.get(userId)?.length) {
      throw new ApplicationException(
        ErrorCase.FORBIDDEN,
        'Debe tener un perfil de hincha o jugador para usar el chat',
      );
    }
  }

  // R6: a pair of users has at most one conversation. If two requests create
  // it at the same time, the unique index rejects the second one and the
  // existing conversation is returned.
  private async findOrCreateConversation(
    firstUserId: number,
    secondUserId: number,
  ): Promise<{ conversation: Conversation; created: boolean }> {
    const draft = this.conversationMapper.toEntity(firstUserId, secondUserId);
    const existing = await this.conversationRepository.findByUsers(
      draft.userOneId,
      draft.userTwoId,
    );
    if (existing) return { conversation: existing, created: false };

    try {
      return {
        conversation: await this.conversationRepository.save(draft),
        created: true,
      };
    } catch (error) {
      if (!(error instanceof DuplicateRecordError)) throw error;
      const concurrent = await this.conversationRepository.findByUsers(
        draft.userOneId,
        draft.userTwoId,
      );
      if (!concurrent) throw error;
      return { conversation: concurrent, created: false };
    }
  }

  // C12 / R8.
  private async getConversationOfParticipant(
    conversationId: number,
    userId: number,
  ): Promise<Conversation> {
    const conversation =
      await this.conversationRepository.findById(conversationId);
    if (!conversation) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la conversación con id ${conversationId}`,
      );
    }
    if (
      conversation.userOneId !== userId &&
      conversation.userTwoId !== userId
    ) {
      throw new ApplicationException(
        ErrorCase.FORBIDDEN,
        'No participa en esta conversación',
      );
    }
    return conversation;
  }

  private cannotTalkToYourself(): ApplicationException {
    return new ApplicationException(
      ErrorCase.INVALID_OPERATION,
      'No puede iniciar una conversación consigo mismo',
    );
  }
}
