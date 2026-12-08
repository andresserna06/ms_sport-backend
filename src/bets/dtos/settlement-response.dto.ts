export class SettlementResponseDto {
  matchId!: number;
  // Bets settled by this call.
  settled!: number;
  won!: number;
  lost!: number;
  voided!: number;
  // Bets that were already settled before (never settled twice, C25).
  alreadySettled!: number;
}

// Active payment methods of the fan, to choose one when betting (C7).
// The reference (card/account number) is never returned.
export class MyPaymentMethodResponseDto {
  id!: number;
  alias!: string;
  paymentMethodId!: number;
}
