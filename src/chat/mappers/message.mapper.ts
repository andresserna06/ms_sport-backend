import { Injectable } from '@nestjs/common';
import { MessageResponseDto } from '../dtos/message-response.dto';
import { Message } from '../entities/message.entity';

@Injectable()
export class MessageMapper {
  // `content` arrives already trimmed and validated (SendMessageDto).
  toEntity(
    conversationId: number,
    senderUserId: number,
    content: string,
    sentAt: Date,
  ): Message {
    const entity = new Message();
    entity.conversationId = conversationId;
    entity.senderUserId = senderUserId;
    entity.content = content;
    entity.sentAt = sentAt;
    return entity;
  }

  toResponseDto(entity: Message): MessageResponseDto {
    return {
      id: entity.id,
      conversationId: entity.conversationId,
      senderUserId: entity.senderUserId,
      content: entity.content,
      sentAt: entity.sentAt,
    };
  }

  toResponseDtoList(entities: Message[]): MessageResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
