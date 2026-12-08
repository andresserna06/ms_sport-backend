import type { Server } from 'socket.io';
import type { AuthenticatedUser } from '../../authentication/interfaces/authenticated-user.interface';
import type { TokenVerifier } from '../../authentication/ports/token-verifier.port';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type { ChatService } from '../services/chat.service';
import { ChatGateway, MESSAGE_NEW_EVENT } from './chat.gateway';

describe('ChatGateway', () => {
  const user: AuthenticatedUser = {
    id: 2,
    email: 'yo@demo.co',
    name: 'Yo',
    roles: ['FAN'],
  };
  const message = {
    id: 50,
    conversationId: 7,
    senderUserId: 2,
    content: 'Hola',
    sentAt: new Date(),
  };

  let chatService: { sendMessage: jest.Mock };
  let emit: jest.Mock;
  let to: jest.Mock;
  let gateway: ChatGateway;
  // The gateway only reads `data.user` and calls `join`.
  const client = { data: { user }, join: jest.fn() } as never;

  beforeEach(() => {
    chatService = {
      sendMessage: jest
        .fn()
        .mockResolvedValue({ message, participantIds: [2, 9] }),
    };
    emit = jest.fn();
    to = jest.fn(() => ({ emit }));
    gateway = new ChatGateway(
      { verify: jest.fn() } as TokenVerifier,
      chatService as unknown as ChatService,
    );
    gateway.server = { to } as unknown as Server;
  });

  it('registers the authentication middleware for the namespace', () => {
    const use = jest.fn();
    gateway.afterInit({ use } as never);
    expect(use).toHaveBeenCalledWith(expect.any(Function));
  });

  it('joins the user to its own room on connection', async () => {
    const join = jest.fn();
    await gateway.handleConnection({ data: { user }, join } as never);
    expect(join).toHaveBeenCalledWith('user:2');
  });

  it('delivers the message to both participants and acks it', async () => {
    const ack = await gateway.sendMessage(client, {
      conversationId: 7,
      content: ' Hola ',
    });

    expect(chatService.sendMessage).toHaveBeenCalledWith(user, {
      conversationId: 7,
      content: 'Hola',
    });
    expect(to).toHaveBeenCalledWith(['user:2', 'user:9']);
    expect(emit).toHaveBeenCalledWith(MESSAGE_NEW_EVENT, message);
    expect(ack).toEqual({ ok: true, message });
  });

  it.each([
    ['no payload', undefined],
    ['an invalid conversation', { conversationId: 'x', content: 'Hola' }],
    ['an empty content', { conversationId: 7, content: '' }],
    ['a too long content', { conversationId: 7, content: 'a'.repeat(1001) }],
    ['unknown fields', { conversationId: 7, content: 'Hola', extra: 1 }],
  ])('rejects %s without calling the service', async (_case, payload) => {
    const ack = await gateway.sendMessage(client, payload);

    expect(ack).toMatchObject({
      ok: false,
      errorCase: ErrorCase.INVALID_OPERATION,
    });
    expect(chatService.sendMessage).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('returns the business error in the ack', async () => {
    chatService.sendMessage.mockRejectedValue(
      new ApplicationException(
        ErrorCase.INVALID_STATE,
        'El destinatario ya no está disponible',
      ),
    );

    expect(
      await gateway.sendMessage(client, { conversationId: 7, content: 'Hola' }),
    ).toEqual({
      ok: false,
      errorCase: ErrorCase.INVALID_STATE,
      message: 'El destinatario ya no está disponible',
    });
    expect(emit).not.toHaveBeenCalled();
  });

  it('hides unexpected errors behind a generic message', async () => {
    chatService.sendMessage.mockRejectedValue(new Error('db down'));

    expect(
      await gateway.sendMessage(client, { conversationId: 7, content: 'Hola' }),
    ).toEqual({
      ok: false,
      errorCase: 'INTERNAL_ERROR',
      message: 'No se pudo enviar el mensaje, intente más tarde',
    });
  });
});
