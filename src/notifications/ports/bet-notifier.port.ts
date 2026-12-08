import {
  type BetPlacedNotificationPayload,
  type BetSettledNotificationPayload,
} from '../templates/bet-notification.templates';

export const BET_NOTIFIER = Symbol('BET_NOTIFIER');

// HU-GC-11 C28. Implementations never throw: a failed email is only logged.
export interface BetNotifier {
  notifyBetPlaced(payload: BetPlacedNotificationPayload): Promise<void>;
  notifyBetSettled(payload: BetSettledNotificationPayload): Promise<void>;
}
