import { All, Controller, Get, HttpCode, HttpStatus, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../authorization/decorators/public.decorator';
import { PaymentsService } from '../services/payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('status/:reference')
  getStatus(@Param('reference') reference: string) {
    return this.paymentsService.getStatusByReference(reference);
  }

  @All('response')
  @Public()
  @HttpCode(HttpStatus.OK)
  response(@Query() query: Record<string, unknown>, @Res() res: Response) {
    const reference = String(query.x_id_invoice ?? query.ref_payco ?? query.x_ref_payco ?? query.reference ?? '');
    const refPayco = String(query.x_ref_payco ?? query.ref_payco ?? '');
    const transactionState = String(query.x_transaction_state ?? query.x_response ?? '');
    const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Resultado de pago</title>
<style>body{font-family:Arial,sans-serif;max-width:760px;margin:24px auto;padding:0 16px}code{background:#f6f6f6;padding:2px 4px}</style></head>
<body>
  <h1>Pago recibido</h1>
  <p>ePayco redirigió la respuesta del pago. El estado final se confirma con el webhook en el backend.</p>
  <ul>
    <li>Referencia (invoice): <code>${this.escape(reference || 'N/A')}</code></li>
    <li>ref_payco: <code>${this.escape(refPayco || 'N/A')}</code></li>
    <li>Estado reportado (no confiable): <code>${this.escape(transactionState || 'N/A')}</code></li>
  </ul>
  <p>Consulta el estado real en <code>GET /payments/status/:reference</code> usando la referencia del ticket.</p>
</body></html>`;
    return res.type('html').send(html);
  }

  private escape(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
