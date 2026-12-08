import type { Request } from 'express';
import type { AuthenticatedUser } from './authenticated-user.interface';

// HTTP request enriched by AuthenticatedUserGuard with the identified user.
export interface AuthenticatedRequest extends Request {
  authenticatedUser?: AuthenticatedUser;
}
