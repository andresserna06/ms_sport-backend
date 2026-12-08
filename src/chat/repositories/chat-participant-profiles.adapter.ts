import { Injectable } from '@nestjs/common';
import { FansService } from '../../fans/services/fans.service';
import { PlayerService } from '../../players/services/player.service';
import type {
  ChatParticipantProfiles,
  ChatProfile,
} from '../ports/chat-participant-profiles.port';

// Answers "who is a fan or a player" through the services exported by the
// fans and players modules (never their repositories or entities).
@Injectable()
export class ChatParticipantProfilesAdapter implements ChatParticipantProfiles {
  constructor(
    private readonly fansService: FansService,
    private readonly playerService: PlayerService,
  ) {}

  async findActiveProfiles(
    userIds: number[],
  ): Promise<Map<number, ChatProfile[]>> {
    const profiles = new Map<number, ChatProfile[]>();
    const uniqueIds = [...new Set(userIds)];
    if (uniqueIds.length === 0) return profiles;

    const [fanUserIds, playerUserIds] = await Promise.all([
      this.fansService.findActiveUserIds(uniqueIds),
      this.playerService.findActiveUserIds(uniqueIds),
    ]);

    const add = (userId: number, profile: ChatProfile) =>
      profiles.set(userId, [...(profiles.get(userId) ?? []), profile]);
    fanUserIds.forEach((userId) => add(userId, 'FAN'));
    playerUserIds.forEach((userId) => add(userId, 'PLAYER'));
    return profiles;
  }
}
