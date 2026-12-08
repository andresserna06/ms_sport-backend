import { Inject, Injectable, Logger } from '@nestjs/common';
import { type BetNotifier } from '../ports/bet-notifier.port';
import {
  NOTIFICATION_CLIENT,
  type NotificationClient,
} from '../ports/notification-client.port';
import {
  SECURITY_USER_CLIENT,
  type SecurityUserClient,
} from '../ports/security-user-client.port';
import {
  buildBetPlacedEmail,
  buildBetSettledEmail,
  type BetPlacedNotificationPayload,
  type BetSettledNotificationPayload,
} from '../templates/bet-notification.templates';

// HU-GC-11 C28. A failed email never fails the bet operation (R19): errors are
// only logged.
@Injectable()
export class BetNotificationsService implements BetNotifier {
  private readonly logger = new Logger(BetNotificationsService.name);

  constructor(
    @Inject(NOTIFICATION_CLIENT)
    private readonly notificationClient: NotificationClient,
    @Inject(SECURITY_USER_CLIENT)
    private readonly securityUserClient: SecurityUserClient,
  ) {}

  // The fan's email comes from the token: no call to ms_security.
  async notifyBetPlaced(payload: BetPlacedNotificationPayload): Promise<void> {
    if (!payload.email) return;
    const { subject, htmlContent } = buildBetPlacedEmail(payload);
    await this.send(payload.email, subject, htmlContent, payload.betId);
  }

  async notifyBetSettled(
    payload: BetSettledNotificationPayload,
  ): Promise<void> {
    let email: string | null = null;
    try {
      email = await this.securityUserClient.findUserEmailById(
        payload.fanUserId,
        payload.authorizationHeader,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo obtener el correo del usuario ${payload.fanUserId}: ${String(error)}`,
      );
    }
    if (!email) {
      this.logger.warn(
        `Apuesta ${payload.betId}: el usuario ${payload.fanUserId} no tiene correo; se omite la notificación`,
      );
      return;
    }
    const { subject, htmlContent } = buildBetSettledEmail(payload);
    await this.send(email, subject, htmlContent, payload.betId);
  }

  private async send(
    to: string,
    subject: string,
    htmlContent: string,
    betId: number,
  ): Promise<void> {
    try {
      await this.notificationClient.sendEmail(to, subject, htmlContent);
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar el correo de la apuesta ${betId}: ${String(error)}`,
      );
    }
  }
}
