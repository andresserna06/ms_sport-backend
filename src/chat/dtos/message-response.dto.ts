export class MessageResponseDto {
  id!: number;
  conversationId!: number;
  senderUserId!: number;
  content!: string;
  sentAt!: Date;
}
