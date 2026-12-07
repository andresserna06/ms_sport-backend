import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '../../authorization/decorators/public.decorator';
import { FakePaymentConfirmDto } from '../dto/fake-payment-confirm.dto';
import { PaymentWebhookService } from '../services/payment-webhook.service';

@Controller('payments/fake')
export class FakePaymentController {
  constructor(private readonly service: PaymentWebhookService) {}

  @Post('confirm')
  @Public()
  @HttpCode(HttpStatus.OK)
  confirm(@Body() body: FakePaymentConfirmDto) {
    return this.service.handleFakeConfirmation(body.reference, body.status);
  }
}
