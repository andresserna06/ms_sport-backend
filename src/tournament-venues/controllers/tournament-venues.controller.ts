import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import { CreateTournamentVenueDto } from '../dtos/create-tournament-venue.dto';
import { ListTournamentVenuesQueryDto } from '../dtos/list-tournament-venues-query.dto';
import { UpdateTournamentVenueDto } from '../dtos/update-tournament-venue.dto';
import { TournamentVenuesService } from '../services/tournament-venues.service';

@Controller()
export class TournamentVenuesController {
  constructor(private readonly service: TournamentVenuesService) {}

  @Post('tournament-venues')
  create(@Body() dto: CreateTournamentVenueDto) {
    return this.service.create(dto);
  }

  @Post('tournaments/:tournamentId/venues/:venueId')
  assign(
    @Param('tournamentId', ParseIntPipe) tournamentId: number,
    @Param('venueId', ParseIntPipe) venueId: number,
  ) {
    return this.service.assign(tournamentId, venueId);
  }

  @Get('tournament-venues')
  findAll(@Query() query: ListTournamentVenuesQueryDto) {
    return this.service.findAll(query);
  }

  @Get('tournament-venues/:id')
  findOne(@IdParam(idParamPipe()) id: number) {
    return this.service.findOne(id);
  }

  @Get('tournaments/:tournamentId/venues')
  findByTournament(
    @Param('tournamentId', ParseIntPipe) tournamentId: number,
  ) {
    return this.service.findByTournament(tournamentId);
  }

  @Get('venues/:venueId/tournaments')
  findByVenue(@Param('venueId', ParseIntPipe) venueId: number) {
    return this.service.findByVenue(venueId);
  }

  @Put('tournament-venues/:id')
  update(
    @IdParam(idParamPipe()) id: number,
    @Body() dto: UpdateTournamentVenueDto,
  ) {
    return this.service.update(id, dto);
  }

  @Delete('tournament-venues/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@IdParam(idParamPipe()) id: number) {
    return this.service.remove(id);
  }

  @Delete('tournaments/:tournamentId/venues/:venueId')
  @HttpCode(HttpStatus.NO_CONTENT)
  unassign(
    @Param('tournamentId', ParseIntPipe) tournamentId: number,
    @Param('venueId', ParseIntPipe) venueId: number,
  ) {
    return this.service.unassign(tournamentId, venueId);
  }
}
