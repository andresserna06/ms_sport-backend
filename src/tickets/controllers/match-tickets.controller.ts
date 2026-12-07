import { Controller, Get } from '@nestjs/common';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import { TicketsService } from '../services/tickets.service';

@Controller('matches/:matchId/tickets')
export class MatchTicketsController {
  constructor(private readonly service: TicketsService) {}

  @Get()
  findByMatch(@IdParam('matchId', idParamPipe()) matchId: number) {
    return this.service.findByMatchId(matchId);
  }
}
