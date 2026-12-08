import {
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import { ListMyBetsQueryDto } from '../dtos/list-bets-query.dto';
import { SetMatchOddsDto } from '../dtos/set-match-odds.dto';
import { BetSettlementService } from '../services/bet-settlement.service';
import { BetsService } from '../services/bets.service';
import { MatchOddsService } from '../services/match-odds.service';

// HU-GC-11, sports admin: odds, betting window, bets and settlement of a match.
@Controller('matches/:matchId')
export class MatchBetsController {
  constructor(
    private readonly matchOddsService: MatchOddsService,
    private readonly betsService: BetsService,
    private readonly settlementService: BetSettlementService,
  ) {}

  // 201 when the odds are created, 200 when they are replaced.
  @Put('odds')
  async setOdds(
    @IdParam('matchId', idParamPipe()) matchId: number,
    @Body() dto: SetMatchOddsDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.matchOddsService.setOdds(matchId, dto);
    response.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
    return result.odds;
  }

  @Get('odds')
  findOdds(@IdParam('matchId', idParamPipe()) matchId: number) {
    return this.matchOddsService.findByMatch(matchId);
  }

  @Patch('odds/open')
  open(@IdParam('matchId', idParamPipe()) matchId: number) {
    return this.matchOddsService.open(matchId);
  }

  @Patch('odds/close')
  close(@IdParam('matchId', idParamPipe()) matchId: number) {
    return this.matchOddsService.close(matchId);
  }

  @Get('bets')
  findBets(
    @IdParam('matchId', idParamPipe()) matchId: number,
    @Query() query: ListMyBetsQueryDto,
  ) {
    return this.betsService.findByMatch(matchId, query.status);
  }

  // Manual settlement (P8). The admin token is reused to look up fan emails.
  @Post('bets/settlement')
  settle(
    @IdParam('matchId', idParamPipe()) matchId: number,
    @Headers('authorization') authorization: string,
  ) {
    return this.settlementService.settleMatch(matchId, authorization);
  }
}
