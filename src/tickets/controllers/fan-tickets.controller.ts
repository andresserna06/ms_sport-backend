import { Controller, Get } from '@nestjs/common';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import { TicketsService } from '../services/tickets.service';

@Controller('fans/:fanId/tickets')
export class FanTicketsController {
  constructor(private readonly service: TicketsService) {}

  @Get()
  findByFan(@IdParam('fanId', idParamPipe()) fanId: number) {
    return this.service.findByFanId(fanId);
  }
}
