import { createHash } from 'crypto';
import { EpaycoSignatureService } from './epayco-signature.service';

describe('EpaycoSignatureService', () => {
  const service = new EpaycoSignatureService();
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env, EPAYCO_P_CUST_ID: 'CUST123', EPAYCO_P_KEY: 'PKEY456' };
  });

  afterAll(() => {
    process.env = env;
  });

  it('validates official ePayco signature formula', () => {
    const body = {
      x_ref_payco: '9999',
      x_transaction_id: 'trx1',
      x_amount: '50000.00',
      x_currency_code: 'COP',
      x_id_invoice: 'TICKET-8-123',
      x_cod_response: '1',
      x_response: 'Aceptada',
    };
    const signature = createHash('sha256')
      .update('CUST123^PKEY456^9999^trx1^50000.00^COP')
      .digest('hex');

    const result = service.verify({ body: { ...body, x_signature: signature }, headers: {} });

    expect(result.signatureValid).toBe(true);
    expect(result.reference).toBe('TICKET-8-123');
    expect(result.invoice).toBe('TICKET-8-123');
    expect(result.epaycoRef).toBe('9999');
    expect(result.status).toBe('APPROVED');
    expect(result.amountRaw).toBe('50000.00');
  });

  it('rejects invalid signature', () => {
    const result = service.verify({
      body: { x_ref_payco: '9999', x_transaction_id: 'trx1', x_amount: '50000.00', x_currency_code: 'COP', x_id_invoice: 'TICKET-8-123', x_cod_response: '1', x_signature: 'bad' },
      headers: {},
    });
    expect(result.signatureValid).toBe(false);
  });

  it('maps x_cod_response states', () => {
    expect(service.verify({ body: { x_id_invoice: 'A', x_cod_response: '2', x_signature: 'x' }, headers: {} }).status).toBe('REJECTED');
    expect(service.verify({ body: { x_id_invoice: 'A', x_cod_response: '3', x_signature: 'x' }, headers: {} }).status).toBe('PENDING');
    expect(service.verify({ body: { x_id_invoice: 'A', x_cod_response: '4', x_signature: 'x' }, headers: {} }).status).toBe('FAILED');
  });
});
