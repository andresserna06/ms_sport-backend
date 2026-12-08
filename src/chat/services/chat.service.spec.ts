import type { AuthenticatedUser } from '../../authentication/interfaces/authenticated-user.interface';
import { DuplicateRecordError } from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import { ConversationMapper } from '../mappers/conversation.mapper';
import { MessageMapper } from '../mappers/message.mapper';
import type {
  ChatParticipantProfiles,
  ChatProfile,
} from '../ports/chat-participant-profiles.port';
import type { ChatUserDirectory } from '../ports/chat-user-directory.port';
import type { ConversationRepository } from '../repositories/conversation.repository';
import type { MessageRepository } from '../repositories/message.repository';
import { ChatService } from './chat.service';

const AUTH = 'Bearer token';

describe('ChatService', () => {
  let conversations: jest.Mocked<ConversationRepository>;
  let messages: jest.Mocked<MessageRepository>;
  let directory: jest.Mocked<ChatUserDirectory>;
  let profiles: jest.Mocked<ChatParticipantProfiles>;
  let service: ChatService;

  const me: AuthenticatedUser = {
    id: 2,
    email: 'yo@demo.co',
    name: 'Yo',
    roles: ['FAN'],
  };
  const ana = {
    id: 9,
    name: 'Ana',
    email: 'ana@demo.co',
    active: true,
    photo: null,
  };

  const conversation = (overrides: Partial<Conversation> = {}) =>
    Object.assign(new Conversation(), {
      id: 7,
      userOneId: 2,
      userTwoId: 9,
      createdAt: new Date('2026-12-01T10:00:00Z'),
      lastMessageAt: null,
      ...overrides,
    });

  // Users with an active fan or player profile.
  const withProfiles = (entries: Record<number, ChatProfile[]>) =>
    profiles.findActiveProfiles.mockImplementation(async (ids) => {
      const result = new Map<number, ChatProfile[]>();
      ids.forEach((id) => entries[id] && result.set(id, entries[id]));
      return result;
    });

  const expectError = async (
    promise: Promise<unknown>,
    errorCase: ErrorCase,
  ) => {
    const error = await promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApplicationException);
    expect((error as ApplicationException).errorCase).toBe(errorCase);
    return error as ApplicationException;
  };

  beforeEach(() => {
    conversations = {
      findById: jest.fn(),
      findByUsers: jest.fn().mockResolvedValue(null),
      findByParticipant: jest.fn().mockResolvedValue([]),
      save: jest.fn(async (entity: Conversation) =>
        Object.assign(entity, { id: 7, createdAt: new Date() }),
      ),
    };
    messages = {
      findByConversationId: jest.fn().mockResolvedValue([]),
      findLastByConversationIds: jest.fn().mockResolvedValue(new Map()),
      saveAndTouchConversation: jest.fn(async (message: Message) =>
        Object.assign(message, { id: 50 }),
      ),
    };
    directory = {
      findByEmail: jest.fn().mockResolvedValue(ana),
      findByIds: jest.fn().mockResolvedValue([ana]),
    };
    profiles = { findActiveProfiles: jest.fn() };
    withProfiles({ 2: ['FAN'], 9: ['PLAYER'] });

    const messageMapper = new MessageMapper();
    service = new ChatService(
      conversations,
      messages,
      directory,
      profiles,
      new ConversationMapper(messageMapper),
      messageMapper,
    );
  });

  describe('startConversation', () => {
    it('creates the conversation with the pair ordered', async () => {
      const result = await service.startConversation(
        me,
        { email: 'ANA@demo.co ' },
        AUTH,
      );

      expect(directory.findByEmail).toHaveBeenCalledWith('ana@demo.co', AUTH);
      expect(conversations.save).toHaveBeenCalledWith(
        expect.objectContaining({ userOneId: 2, userTwoId: 9 }),
      );
      expect(result.created).toBe(true);
      expect(result.conversation.participant).toEqual({
        userId: 9,
        name: 'Ana',
        email: 'ana@demo.co',
        photo: null,
        profiles: ['PLAYER'],
      });
    });

    it('returns the existing conversation instead of creating another', async () => {
      conversations.findByUsers.mockResolvedValue(conversation());

      const result = await service.startConversation(
        me,
        { email: 'ana@demo.co' },
        AUTH,
      );

      expect(result.created).toBe(false);
      expect(result.conversation.id).toBe(7);
      expect(conversations.save).not.toHaveBeenCalled();
    });

    it('returns the conversation created at the same time by the other user', async () => {
      conversations.findByUsers
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(conversation());
      conversations.save.mockRejectedValue(new DuplicateRecordError());

      const result = await service.startConversation(
        me,
        { email: 'ana@demo.co' },
        AUTH,
      );

      expect(result).toMatchObject({ created: false, conversation: { id: 7 } });
    });

    it('rejects a user without fan or player profile', async () => {
      withProfiles({ 9: ['PLAYER'] });
      await expectError(
        service.startConversation(me, { email: 'ana@demo.co' }, AUTH),
        ErrorCase.FORBIDDEN,
      );
      expect(directory.findByEmail).not.toHaveBeenCalled();
    });

    it('rejects starting a conversation with yourself', async () => {
      await expectError(
        service.startConversation(me, { email: 'YO@demo.co' }, AUTH),
        ErrorCase.INVALID_OPERATION,
      );
      expect(directory.findByEmail).not.toHaveBeenCalled();
    });

    it.each([
      ['does not exist', null, { 2: ['FAN'], 9: ['PLAYER'] }],
      ['is inactive', { ...ana, active: false }, { 2: ['FAN'], 9: ['PLAYER'] }],
      ['has no fan or player profile', ana, { 2: ['FAN'] }],
    ] as const)(
      'answers "not available" when the recipient %s',
      async (_case, recipient, entries) => {
        directory.findByEmail.mockResolvedValue(recipient);
        withProfiles(entries as unknown as Record<number, ChatProfile[]>);

        const error = await expectError(
          service.startConversation(me, { email: 'ana@demo.co' }, AUTH),
          ErrorCase.NOT_FOUND,
        );
        expect(error.message).toBe('El destinatario no está disponible');
        expect(conversations.save).not.toHaveBeenCalled();
      },
    );
  });

  describe('listConversations', () => {
    it('shows the current name of the other participant, read in one call', async () => {
      const last = Object.assign(new Message(), {
        id: 3,
        conversationId: 7,
        senderUserId: 9,
        content: 'Hola',
        sentAt: new Date(),
      });
      conversations.findByParticipant.mockResolvedValue([conversation()]);
      messages.findLastByConversationIds.mockResolvedValue(
        new Map([[7, last]]),
      );

      const result = await service.listConversations(me, AUTH);

      expect(directory.findByIds).toHaveBeenCalledTimes(1);
      expect(directory.findByIds).toHaveBeenCalledWith([9], AUTH);
      expect(result).toHaveLength(1);
      expect(result[0].participant.name).toBe('Ana');
      expect(result[0].lastMessage?.content).toBe('Hola');
    });

    it('still lists the conversations when ms_security gives no names', async () => {
      conversations.findByParticipant.mockResolvedValue([conversation()]);
      directory.findByIds.mockResolvedValue([]);

      const [item] = await service.listConversations(me, AUTH);

      expect(item.participant).toMatchObject({ userId: 9, name: null });
    });

    it('does not call ms_security when there are no conversations', async () => {
      expect(await service.listConversations(me, AUTH)).toEqual([]);
      expect(directory.findByIds).not.toHaveBeenCalled();
    });
  });

  describe('getMessages', () => {
    it('returns the history to a participant', async () => {
      conversations.findById.mockResolvedValue(conversation());
      await service.getMessages(me, 7);
      expect(messages.findByConversationId).toHaveBeenCalledWith(7);
    });

    it('answers 404 when the conversation does not exist', async () => {
      conversations.findById.mockResolvedValue(null);
      await expectError(service.getMessages(me, 7), ErrorCase.NOT_FOUND);
    });

    it('forbids reading a conversation of other users', async () => {
      conversations.findById.mockResolvedValue(
        conversation({ userOneId: 4, userTwoId: 9 }),
      );
      await expectError(service.getMessages(me, 7), ErrorCase.FORBIDDEN);
      expect(messages.findByConversationId).not.toHaveBeenCalled();
    });
  });

  describe('sendMessage', () => {
    beforeEach(() => conversations.findById.mockResolvedValue(conversation()));

    it('saves the trimmed message and returns both participants', async () => {
      const result = await service.sendMessage(me, {
        conversationId: 7,
        content: '  Hola  ',
      });

      expect(messages.saveAndTouchConversation).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 7,
          senderUserId: 2,
          content: 'Hola',
          sentAt: expect.any(Date) as Date,
        }),
      );
      expect(result.message).toMatchObject({ id: 50, content: 'Hola' });
      expect(result.participantIds).toEqual([2, 9]);
    });

    it('rejects an empty message', async () => {
      await expectError(
        service.sendMessage(me, { conversationId: 7, content: '   ' }),
        ErrorCase.INVALID_OPERATION,
      );
      expect(messages.saveAndTouchConversation).not.toHaveBeenCalled();
    });

    it('forbids writing in a conversation of other users', async () => {
      conversations.findById.mockResolvedValue(
        conversation({ userOneId: 4, userTwoId: 9 }),
      );
      await expectError(
        service.sendMessage(me, { conversationId: 7, content: 'Hola' }),
        ErrorCase.FORBIDDEN,
      );
    });

    it('rejects the message when the recipient is no longer a fan or player', async () => {
      withProfiles({ 2: ['FAN'] });
      const error = await expectError(
        service.sendMessage(me, { conversationId: 7, content: 'Hola' }),
        ErrorCase.INVALID_STATE,
      );
      expect(error.message).toBe('El destinatario ya no está disponible');
      expect(messages.saveAndTouchConversation).not.toHaveBeenCalled();
    });
  });
});
