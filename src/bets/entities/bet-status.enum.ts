// Life cycle of a bet (HU-GC-11).
// AWAITING_PAYMENT -> PENDING (payment approved) or PAYMENT_FAILED (rejected).
// PENDING -> WON | LOST | VOID (settlement) or CANCELLED (by the fan).
// A payment approved after the match started leaves the bet VOID (refund).
export enum BetStatus {
  AWAITING_PAYMENT = 'AWAITING_PAYMENT',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  PENDING = 'PENDING',
  WON = 'WON',
  LOST = 'LOST',
  VOID = 'VOID',
  CANCELLED = 'CANCELLED',
}

export const SETTLED_BET_STATUSES: readonly BetStatus[] = [
  BetStatus.WON,
  BetStatus.LOST,
  BetStatus.VOID,
];
