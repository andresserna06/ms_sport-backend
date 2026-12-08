export const CHAT_USER_DIRECTORY = Symbol('CHAT_USER_DIRECTORY');

// Public data of an ms_security user, as the chat needs it.
export interface ChatUserSummary {
  id: number;
  name: string;
  email: string;
  active: boolean;
  // Profile photo (URL or base64 data URL); null when the user has none.
  photo: string | null;
}

// Users live in ms_security. The calls are made with the token of the user
// using the chat (authorizationHeader = "Bearer <token>").
export interface ChatUserDirectory {
  // null when no user has that e-mail.
  // Throws SERVICE_UNAVAILABLE (503) when ms_security cannot be reached.
  findByEmail(
    email: string,
    authorizationHeader: string,
  ): Promise<ChatUserSummary | null>;
  // Users that exist among `ids`. Returns an empty list when ms_security
  // cannot be reached, so a conversation list still loads (names unknown).
  findByIds(
    ids: number[],
    authorizationHeader: string,
  ): Promise<ChatUserSummary[]>;
}
