import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '../../authorization/decorators/public.decorator';
import { PaymentWebhookService } from '../services/payment-webhook.service';

@Controller('payments/webhooks/epayco')
export class EpaycoWebhookController {
  private readonly logger = new Logger(EpaycoWebhookController.name);

  constructor(private readonly service: PaymentWebhookService) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  handlePost(
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
  ) {
    const payload = { ...(query ?? {}), ...(body ?? {}) };
    this.logReceived('POST', payload);
    return this.service.handleEpaycoConfirmation(payload);
  }

  @Get()
  @Public()
  @HttpCode(HttpStatus.OK)
  handleGet(@Query() query: Record<string, unknown>) {
    const payload = { ...(query ?? {}) };
    this.logReceived('GET', payload);
    return this.service.handleEpaycoConfirmation(payload);
  }

  private logReceived(method: 'GET' | 'POST', payload: Record<string, unknown>): void {
    const reference = String(payload['x_id_invoice'] ?? payload['x_extra1'] ?? '').trim() || 'n/a';
    const refPayco = String(payload['x_ref_payco'] ?? '').trim() || 'n/a';
    const responseCode = String(payload['x_cod_response'] ?? payload['x_response'] ?? '').trim() || 'n/a';
    this.logger.log(
      `Webhook received method=${method} reference=${reference} refPayco=${refPayco} responseCode=${responseCode}`,
    );
  }
}
