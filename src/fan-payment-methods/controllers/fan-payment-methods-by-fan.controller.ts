import { Controller, Get } from '@nestjs/common';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import { FanPaymentMethodsService } from '../services/fan-payment-methods.service';

@Controller('fans/:fanId/payment-methods')
export class FanPaymentMethodsByFanController {
  constructor(private readonly service: FanPaymentMethodsService) {}

  @Get()
  findByFan(@IdParam('fanId', idParamPipe()) fanId: number) {
    return this.service.findByFanId(fanId);
  }
}
