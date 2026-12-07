export class EpaycoWebhookDto {
  x_cust_id_cliente?: string;
  x_ref_payco?: string;
  ref_payco?: string;
  x_id_invoice?: string;
  x_transaction_id?: string;
  x_amount?: string | number;
  x_currency_code?: string;
  x_signature?: string;
  x_cod_response?: string | number;
  x_response?: string;
  x_response_reason_text?: string;
  x_transaction_state?: string;
  x_approval_code?: string;
  x_test_request?: string;
  [key: string]: unknown;
}
