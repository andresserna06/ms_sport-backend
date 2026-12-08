import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Bet } from '../bets/entities/bet.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { HttpNotificationClient } from './clients/http-notification.client';
import { HttpSecurityUserClient } from './clients/http-security-user.client';
import { MATCH_NOTIFICATION_RECIPIENTS_PROVIDER } from './ports/match-notification-recipients.port';
import { BET_NOTIFIER } from './ports/bet-notifier.port';
import { MATCH_NOTIFIER } from './ports/match-notifier.port';
import { MATCH_PREVIOUS_ATTENDEES_REPOSITORY } from './ports/match-previous-attendees.repository';
import { NOTIFICATION_CLIENT } from './ports/notification-client.port';
import { SECURITY_USER_CLIENT } from './ports/security-user-client.port';
import { TypeOrmMatchNotificationRecipientsProvider } from './repositories/match-notification-recipients.typeorm.provider';
import { MatchPreviousAttendeesTypeOrmRepository } from './repositories/match-previous-attendees.typeorm.repository';
import { BetNotificationsService } from './services/bet-notifications.service';
import { MatchNotificationsService } from './services/match-notifications.service';

@Module({
  imports: [TypeOrmModule.forFeature([Ticket, Bet])],
  providers: [
    MatchNotificationsService,
    BetNotificationsService,
    { provide: BET_NOTIFIER, useExisting: BetNotificationsService },
    {
      provide: MATCH_NOTIFIER,
      useExisting: MatchNotificationsService,
    },
    {
      provide: NOTIFICATION_CLIENT,
      useClass: HttpNotificationClient,
    },
    {
      provide: MATCH_NOTIFICATION_RECIPIENTS_PROVIDER,
      useClass: TypeOrmMatchNotificationRecipientsProvider,
    },
    {
      provide: MATCH_PREVIOUS_ATTENDEES_REPOSITORY,
      useClass: MatchPreviousAttendeesTypeOrmRepository,
    },
    {
      provide: SECURITY_USER_CLIENT,
      useClass: HttpSecurityUserClient,
    },
  ],
  exports: [MatchNotificationsService, MATCH_NOTIFIER, BET_NOTIFIER],
})
export class NotificationsModule {}
