import { Controller, Get, Query } from '@nestjs/common';
import { ListMatchOddsQueryDto } from '../dtos/match-odds-response.dto';
import { MatchOddsService } from '../services/match-odds.service';

// HU-GC-11 C3: matches available to bet on (open=true) with their odds.
@Controller('match-odds')
export class MatchOddsController {
  constructor(private readonly service: MatchOddsService) {}

  @Get()
  findAll(@Query() query: ListMatchOddsQueryDto) {
    return this.service.findAll(query.open === true);
  }
}
