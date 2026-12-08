import {
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../authentication/decorators/current-user.decorator';
import { AuthenticatedUserGuard } from '../../authentication/guards/authenticated-user.guard';
import type { AuthenticatedUser } from '../../authentication/interfaces/authenticated-user.interface';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import { StartConversationDto } from '../dtos/start-conversation.dto';
import { ChatService } from '../services/chat.service';

// HU-GH-01. Permission per route is checked by the global RemotePermissionGuard;
// AuthenticatedUserGuard only identifies who is calling.
@Controller('chat')
@UseGuards(AuthenticatedUserGuard)
export class ChatController {
  constructor(private readonly service: ChatService) {}

  // 201 when the conversation is created, 200 when it already existed (C7).
  @Post('conversations')
  async startConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartConversationDto,
    @Headers('authorization') authorization: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.service.startConversation(
      user,
      dto,
      authorization,
    );
    response.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
    return result.conversation;
  }

  @Get('conversations')
  listConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('authorization') authorization: string,
  ) {
    return this.service.listConversations(user, authorization);
  }

  @Get('conversations/:id/messages')
  getMessages(
    @CurrentUser() user: AuthenticatedUser,
    @IdParam(idParamPipe()) conversationId: number,
  ) {
    return this.service.getMessages(user, conversationId);
  }
}
