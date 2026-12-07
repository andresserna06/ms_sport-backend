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
import { CreateFanTeamDto } from '../dtos/create-fan-team.dto';
import { ListFanTeamsQueryDto } from '../dtos/list-fan-teams-query.dto';
import { UpdateFanTeamDto } from '../dtos/update-fan-team.dto';
import { FanTeamsService } from '../services/fan-teams.service';

@Controller()
export class FanTeamsController {
  constructor(private readonly service: FanTeamsService) {}

  @Post('fan-teams')
  create(@Body() dto: CreateFanTeamDto) {
    return this.service.create(dto);
  }

  @Post('fans/:fanId/teams/:teamId')
  followTeam(
    @Param('fanId', ParseIntPipe) fanId: number,
    @Param('teamId', ParseIntPipe) teamId: number,
  ) {
    return this.service.followTeam(fanId, teamId);
  }

  @Get('fan-teams')
  findAll(@Query() query: ListFanTeamsQueryDto) {
    return this.service.findAll(query);
  }

  @Get('fan-teams/:id')
  findOne(@IdParam(idParamPipe()) id: number) {
    return this.service.findOne(id);
  }

  @Get('fans/:fanId/teams')
  findTeamsByFan(@Param('fanId', ParseIntPipe) fanId: number) {
    return this.service.findTeamsByFan(fanId);
  }

  @Get('teams/:teamId/fans')
  findFansByTeam(@Param('teamId', ParseIntPipe) teamId: number) {
    return this.service.findFansByTeam(teamId);
  }

  @Put('fan-teams/:id')
  update(@IdParam(idParamPipe()) id: number, @Body() dto: UpdateFanTeamDto) {
    return this.service.update(id, dto);
  }

  @Delete('fan-teams/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@IdParam(idParamPipe()) id: number) {
    return this.service.remove(id);
  }

  @Delete('fans/:fanId/teams/:teamId')
  @HttpCode(HttpStatus.NO_CONTENT)
  unfollowTeam(
    @Param('fanId', ParseIntPipe) fanId: number,
    @Param('teamId', ParseIntPipe) teamId: number,
  ) {
    return this.service.unfollowTeam(fanId, teamId);
  }
}
