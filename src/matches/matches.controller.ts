import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import { UpdateMatchDto } from './dto/update-match.dto';
import { FindMatchesQueryDto } from './dto/find-matches-query.dto';
import { MatchesService } from './matches.service';

@Controller('matches')
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Get()
  findAll(@Query() query: FindMatchesQueryDto) {
    return this.matchesService.findAll(query);
  }

  @Patch(':id/start')
  start(@Param('id', ParseIntPipe) id: number) {
    return this.matchesService.startMatch(id);
  }

  @Patch(':id/ticket-sales/enable')
  enableTicketSales(@Param('id', ParseIntPipe) id: number) {
    return this.matchesService.enableTicketSales(id);
  }

  @Patch(':id/ticket-sales/disable')
  disableTicketSales(@Param('id', ParseIntPipe) id: number) {
    return this.matchesService.disableTicketSales(id);
  }

  @Patch(':id/cancel')
  cancel(@Param('id', ParseIntPipe) id: number, @Headers('authorization') authorization: string) {
    return this.matchesService.cancelMatch(id, authorization);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.matchesService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateMatchDto) {
    return this.matchesService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.matchesService.remove(id);
  }
}