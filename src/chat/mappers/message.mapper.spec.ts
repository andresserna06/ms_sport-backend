import { MessageMapper } from './message.mapper';

describe('MessageMapper', () => {
  const mapper = new MessageMapper();
  const sentAt = new Date('2026-12-02T10:00:00Z');

  it('builds the entity with the server time', () => {
    expect(mapper.toEntity(7, 2, 'Hola', sentAt)).toMatchObject({
      conversationId: 7,
      senderUserId: 2,
      content: 'Hola',
      sentAt,
    });
  });

  it('maps a list keeping the order', () => {
    const first = Object.assign(mapper.toEntity(7, 2, 'a', sentAt), { id: 1 });
    const second = Object.assign(mapper.toEntity(7, 9, 'b', sentAt), { id: 2 });

    expect(mapper.toResponseDtoList([first, second])).toEqual([
      { id: 1, conversationId: 7, senderUserId: 2, content: 'a', sentAt },
      { id: 2, conversationId: 7, senderUserId: 9, content: 'b', sentAt },
    ]);
  });
});
