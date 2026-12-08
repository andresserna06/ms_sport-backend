import { Logger } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type { AuthenticatedSocketData } from '../interfaces/authenticated-socket-data.interface';
import type {
  ProtectedResource,
  TokenVerifier,
} from '../ports/token-verifier.port';

export const WS_UNAUTHORIZED_MESSAGE = 'No autorizado';

// Error sent to the client in `connect_error` (Socket.IO forwards `data`).
export interface WsAuthenticationError extends Error {
  data: { errorCase: ErrorCase };
}

type SocketMiddleware = (socket: Socket, next: (error?: Error) => void) => void;

const logger = new Logger('WsAuthentication');

// Socket.IO middleware that authenticates the handshake before the connection
// is accepted. The client sends the raw token: io(url, { auth: { token } }).
// `resource` is the permission registered in ms_security for the namespace
// (e.g. { url: '/chat', method: 'GET' }). The user is stored in socket.data.user.
//
// Usage inside a gateway:
//   afterInit(server: Namespace) {
//     server.use(createWsAuthenticationMiddleware(this.tokenVerifier, { url: '/chat', method: 'GET' }));
//   }
export function createWsAuthenticationMiddleware(
  tokenVerifier: TokenVerifier,
  resource: ProtectedResource,
): SocketMiddleware {
  return (socket, next) => {
    const auth = socket.handshake.auth as { token?: unknown } | undefined;
    const token = typeof auth?.token === 'string' ? auth.token : '';

    tokenVerifier
      .verify(token, resource)
      .then((user) => {
        (socket.data as AuthenticatedSocketData).user = user;
        next();
      })
      .catch((error: unknown) => {
        logger.debug(
          `Socket ${socket.id} rejected for ${resource.method} ${resource.url}: ${String(error)}`,
        );
        next(toWsError(error));
      });
  };
}

function toWsError(error: unknown): WsAuthenticationError {
  const known = error instanceof ApplicationException;
  const wsError = new Error(
    known ? error.message : WS_UNAUTHORIZED_MESSAGE,
  ) as WsAuthenticationError;
  wsError.data = {
    errorCase: known ? error.errorCase : ErrorCase.UNAUTHORIZED,
  };
  return wsError;
}
