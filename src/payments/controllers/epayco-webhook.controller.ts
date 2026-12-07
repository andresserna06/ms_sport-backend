import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '../../authorization/decorators/public.decorator';
import { PaymentWebhookService } from '../services/payment-webhook.service';

@Controller('payments/webhooks/epayco')
export class EpaycoWebhookController {
  constructor(private readonly service: PaymentWebhookService) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.OK)
  handlePost(
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
  ) {
    return this.service.handleEpaycoConfirmation({ ...(query ?? {}), ...(body ?? {}) });
  }

  @Get()
  @Public()
  @HttpCode(HttpStatus.OK)
  handleGet(@Query() query: Record<string, unknown>) {
    return this.service.handleEpaycoConfirmation({ ...(query ?? {}) });
  }
}
