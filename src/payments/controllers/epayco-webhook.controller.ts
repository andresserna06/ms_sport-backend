import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Query,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Public } from '../../authorization/decorators/public.decorator';
import { PaymentWebhookService } from '../services/payment-webhook.service';

const webhookValidationPipe = new ValidationPipe({
  whitelist: false,
  forbidNonWhitelisted: false,
  transform: false,
  validateCustomDecorators: false,
});

@Controller('payments/webhooks/epayco')
export class EpaycoWebhookController {
  private readonly logger = new Logger(EpaycoWebhookController.name);

  constructor(private readonly service: PaymentWebhookService) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  @UsePipes(webhookValidationPipe)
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
  @UsePipes(webhookValidationPipe)
  handleGet(@Query() query: Record<string, unknown>) {
    const payload = { ...(query ?? {}) };
    this.logReceived('GET', payload);
    return this.service.handleEpaycoConfirmation(payload);
  }

  private logReceived(method: 'GET' | 'POST', payload: Record<string, unknown>): void {
    const keys = Object.keys(payload ?? {});
    this.logger.log(
      `ePayco webhook received method=${method} keys=${keys.join(',')} x_id_invoice=${String(payload.x_id_invoice ?? '')} x_ref_payco=${String(payload.x_ref_payco ?? '')} x_cod_response=${String(payload.x_cod_response ?? '')} x_amount=${String(payload.x_amount ?? '')} x_currency_code=${String(payload.x_currency_code ?? '')}`,
    );
  }
}
