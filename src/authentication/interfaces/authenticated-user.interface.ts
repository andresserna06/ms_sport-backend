// User identified from the JWT issued by ms_security.
// `id` comes from the `sub` claim (ms_security user id).
export interface AuthenticatedUser {
  id: number;
  email: string;
  name: string;
  roles: string[];
}
