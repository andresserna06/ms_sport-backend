import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '../../authorization/decorators/public.decorator';
import { EpaycoWebhookDto } from '../dto/epayco-webhook.dto';
import { PaymentWebhookService } from '../services/payment-webhook.service';

@Controller('payments/webhooks/epayco')
export class EpaycoWebhookController {
  constructor(private readonly service: PaymentWebhookService) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  handle(@Body() body: EpaycoWebhookDto) {
    return this.service.handleEpaycoConfirmation(body as Record<string, unknown>);
  }
}
