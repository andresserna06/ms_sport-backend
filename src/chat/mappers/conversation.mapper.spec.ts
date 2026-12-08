import { Conversation } from '../entities/conversation.entity';
import { Message } from '../entities/message.entity';
import { ConversationMapper } from './conversation.mapper';
import { MessageMapper } from './message.mapper';

describe('ConversationMapper', () => {
  const mapper = new ConversationMapper(new MessageMapper());

  const conversation = (): Conversation =>
    Object.assign(new Conversation(), {
      id: 7,
      userOneId: 2,
      userTwoId: 9,
      createdAt: new Date('2026-12-01T10:00:00Z'),
      lastMessageAt: null,
    });

  it('stores the pair ordered whatever the order received', () => {
    expect(mapper.toEntity(9, 2)).toMatchObject({ userOneId: 2, userTwoId: 9 });
    expect(mapper.toEntity(2, 9)).toMatchObject({ userOneId: 2, userTwoId: 9 });
    expect(mapper.toEntity(2, 9).lastMessageAt).toBeNull();
  });

  it('returns the other participant for each side', () => {
    expect(mapper.otherParticipantId(conversation(), 2)).toBe(9);
    expect(mapper.otherParticipantId(conversation(), 9)).toBe(2);
  });

  it('maps the participant data and the last message', () => {
    const last = Object.assign(new Message(), {
      id: 3,
      conversationId: 7,
      senderUserId: 9,
      content: 'Hola',
      sentAt: new Date('2026-12-02T10:00:00Z'),
    });

    expect(
      mapper.toResponseDto(
        conversation(),
        2,
        {
          id: 9,
          name: 'Ana',
          email: 'ana@demo.co',
          active: true,
          photo: 'https://cdn.demo.co/ana.jpg',
        },
        ['FAN', 'PLAYER'],
        last,
      ),
    ).toEqual({
      id: 7,
      participant: {
        userId: 9,
        name: 'Ana',
        email: 'ana@demo.co',
        photo: 'https://cdn.demo.co/ana.jpg',
        profiles: ['FAN', 'PLAYER'],
      },
      lastMessage: {
        id: 3,
        conversationId: 7,
        senderUserId: 9,
        content: 'Hola',
        sentAt: new Date('2026-12-02T10:00:00Z'),
      },
      createdAt: new Date('2026-12-01T10:00:00Z'),
      lastMessageAt: null,
    });
  });

  it('leaves name and email null when ms_security did not answer', () => {
    const dto = mapper.toResponseDto(
      conversation(),
      9,
      undefined,
      [],
      undefined,
    );
    expect(dto.participant).toEqual({
      userId: 2,
      name: null,
      email: null,
      photo: null,
      profiles: [],
    });
    expect(dto.lastMessage).toBeNull();
  });
});
