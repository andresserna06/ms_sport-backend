import type { ChatProfile } from '../ports/chat-participant-profiles.port';
import { MessageResponseDto } from './message-response.dto';

// The other participant of the conversation (never the current user).
// name, email and photo are null when ms_security could not be reached;
// photo is also null when the user has no profile photo.
export class ConversationParticipantDto {
  userId!: number;
  name!: string | null;
  email!: string | null;
  photo!: string | null;
  profiles!: ChatProfile[];
}

export class ConversationResponseDto {
  id!: number;
  participant!: ConversationParticipantDto;
  lastMessage!: MessageResponseDto | null;
  createdAt!: Date;
  lastMessageAt!: Date | null;
}
