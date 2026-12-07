export class EpaycoWebhookDto {
  x_ref_payco?: string;
  ref_payco?: string;
  x_transaction_id?: string;
  x_transaction_state?: string;
  x_response?: string;
  x_amount?: string | number;
  x_currency_code?: string;
  x_signature?: string;
  x_response_reason?: string;
  [key: string]: unknown;
}
