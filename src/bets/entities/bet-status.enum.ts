// Life cycle of a bet (HU-GC-11).
// PENDING -> WON | LOST | VOID (settlement) or CANCELLED (by the fan).
export enum BetStatus {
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
