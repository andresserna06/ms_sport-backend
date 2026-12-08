import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthenticationModule } from '../authentication/authentication.module';
import { FansModule } from '../fans/fans.module';
import { PlayersModule } from '../players/players.module';
import { HttpChatUserDirectoryClient } from './clients/http-chat-user-directory.client';
import { ChatController } from './controllers/chat.controller';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { ChatGateway } from './gateways/chat.gateway';
import { ConversationMapper } from './mappers/conversation.mapper';
import { MessageMapper } from './mappers/message.mapper';
import { CHAT_PARTICIPANT_PROFILES } from './ports/chat-participant-profiles.port';
import { CHAT_USER_DIRECTORY } from './ports/chat-user-directory.port';
import { ChatParticipantProfilesAdapter } from './repositories/chat-participant-profiles.adapter';
import { CONVERSATION_REPOSITORY } from './repositories/conversation.repository';
import { ConversationTypeOrmRepository } from './repositories/conversation.typeorm.repository';
import { MESSAGE_REPOSITORY } from './repositories/message.repository';
import { MessageTypeOrmRepository } from './repositories/message.typeorm.repository';
import { ChatService } from './services/chat.service';

// HU-GH-01: private chat between fans and players.
@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, Message]),
    AuthenticationModule,
    FansModule,
    PlayersModule,
  ],
  controllers: [ChatController],
  providers: [
    ChatService,
    ChatGateway,
    ConversationMapper,
    MessageMapper,
    {
      provide: CONVERSATION_REPOSITORY,
      useClass: ConversationTypeOrmRepository,
    },
    { provide: MESSAGE_REPOSITORY, useClass: MessageTypeOrmRepository },
    { provide: CHAT_USER_DIRECTORY, useClass: HttpChatUserDirectoryClient },
    {
      provide: CHAT_PARTICIPANT_PROFILES,
      useClass: ChatParticipantProfilesAdapter,
    },
  ],
})
export class ChatModule {}
