import type { Socket } from 'socket.io';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type { TokenVerifier } from '../ports/token-verifier.port';
import {
  createWsAuthenticationMiddleware,
  WS_UNAUTHORIZED_MESSAGE,
  type WsAuthenticationError,
} from './ws-authentication.middleware';

describe('createWsAuthenticationMiddleware', () => {
  const user = { id: 7, email: 'laura@example.com', name: 'Laura', roles: [] };
  const resource = { url: '/chat', method: 'GET' };

  const createSocket = (auth: Record<string, unknown> | undefined) =>
    ({ id: 'socket-1', handshake: { auth }, data: {} }) as unknown as Socket;

  const run = (verifier: TokenVerifier, socket: Socket) =>
    new Promise<WsAuthenticationError | undefined>((resolve) => {
      createWsAuthenticationMiddleware(verifier, resource)(socket, (error) =>
        resolve(error as WsAuthenticationError | undefined),
      );
    });

  const rejectingVerifier = (error: unknown) => ({
    verify: jest.fn().mockRejectedValue(error),
  });

  it('accepts the connection and stores the user when the token is valid', async () => {
    const verifier = { verify: jest.fn().mockResolvedValue(user) };
    const socket = createSocket({ token: 'abc.def.ghi' });

    const error = await run(verifier, socket);

    expect(error).toBeUndefined();
    expect(verifier.verify).toHaveBeenCalledWith('abc.def.ghi', resource);
    expect(socket.data).toEqual({ user });
  });

  it.each([
    [ErrorCase.UNAUTHORIZED, 'No autorizado'],
    [ErrorCase.FORBIDDEN, 'No tiene permiso para realizar esta acción'],
    [
      ErrorCase.SERVICE_UNAVAILABLE,
      'El servicio de autorización no está disponible',
    ],
  ])(
    'rejects the connection with %s and its message',
    async (errorCase, message) => {
      const verifier = rejectingVerifier(
        new ApplicationException(errorCase, message),
      );
      const socket = createSocket({ token: 'abc.def.ghi' });

      const error = await run(verifier, socket);

      expect(error?.message).toBe(message);
      expect(error?.data).toEqual({ errorCase });
      expect(socket.data).toEqual({});
    },
  );

  it('hides unexpected errors behind "No autorizado"', async () => {
    const verifier = rejectingVerifier(new Error('boom'));

    const error = await run(verifier, createSocket({ token: 'abc.def.ghi' }));

    expect(error?.message).toBe(WS_UNAUTHORIZED_MESSAGE);
    expect(error?.data).toEqual({ errorCase: ErrorCase.UNAUTHORIZED });
  });

  it.each([
    ['no auth object', undefined],
    ['no token', {}],
    ['a token that is not a string', { token: 123 }],
  ])(
    'sends an empty token to the verifier when there is %s',
    async (_case, auth) => {
      const verifier = rejectingVerifier(
        new ApplicationException(ErrorCase.UNAUTHORIZED, 'No autorizado'),
      );

      await run(verifier, createSocket(auth));

      expect(verifier.verify).toHaveBeenCalledWith('', resource);
    },
  );
});
