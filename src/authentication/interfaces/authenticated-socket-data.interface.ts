import type { AuthenticatedUser } from './authenticated-user.interface';

// Data stored in `socket.data` once the WebSocket handshake is authenticated.
export interface AuthenticatedSocketData {
  user: AuthenticatedUser;
}
