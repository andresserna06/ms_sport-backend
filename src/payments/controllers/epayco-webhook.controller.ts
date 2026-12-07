import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
  constructor(private readonly service: PaymentWebhookService) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  @UsePipes(webhookValidationPipe)
  handlePost(
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
  ) {
    return this.service.handleEpaycoConfirmation({ ...(query ?? {}), ...(body ?? {}) });
  }

  @Get()
  @Public()
  @HttpCode(HttpStatus.OK)
  @UsePipes(webhookValidationPipe)
  handleGet(@Query() query: Record<string, unknown>) {
    return this.service.handleEpaycoConfirmation({ ...(query ?? {}) });
  }
}
