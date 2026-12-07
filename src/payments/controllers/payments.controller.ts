import { Controller, Get, Param } from '@nestjs/common';
import { PaymentsService } from '../services/payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('status/:reference')
  getStatus(@Param('reference') reference: string) {
    return this.paymentsService.getStatusByReference(reference);
  }
}
