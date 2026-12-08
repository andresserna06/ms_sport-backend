import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');

// Resource the user wants to access, in the same format ms_security uses for
// its permissions (e.g. { url: '/chat', method: 'GET' }).
export interface ProtectedResource {
  url: string;
  method: string;
}

export interface TokenVerifier {
  // Verifies that the raw token is valid (signature and active session) and
  // that its owner may access the resource. Returns who the user is.
  // Throws UNAUTHORIZED (401), FORBIDDEN (403) or SERVICE_UNAVAILABLE (503).
  verify(
    token: string,
    resource: ProtectedResource,
  ): Promise<AuthenticatedUser>;
}
