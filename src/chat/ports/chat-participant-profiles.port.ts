export const CHAT_PARTICIPANT_PROFILES = Symbol('CHAT_PARTICIPANT_PROFILES');

export type ChatProfile = 'FAN' | 'PLAYER';

// Who can use the chat: ms_security users with an active fan or player
// profile in ms_sports (HU-GH-01 C4, D3).
export interface ChatParticipantProfiles {
  // Active profiles of each user. Users without any are not in the map.
  findActiveProfiles(userIds: number[]): Promise<Map<number, ChatProfile[]>>;
}
