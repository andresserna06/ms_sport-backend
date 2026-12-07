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
import { CreateSpatialPositionDto } from '../dtos/create-spatial-position.dto';
import { ListMatchPositionsQueryDto } from '../dtos/list-match-positions-query.dto';
import { RecordMatchPositionsDto } from '../dtos/record-match-positions.dto';
import { UpdateSpatialPositionDto } from '../dtos/update-spatial-position.dto';
import { SpatialPositionsService } from '../services/spatial-positions.service';

@Controller()
export class SpatialPositionsController {
  constructor(private readonly service: SpatialPositionsService) {}

  @Post('spatial-positions')
  create(@Body() dto: CreateSpatialPositionDto) {
    return this.service.create(dto);
  }

  @Get('spatial-positions')
  findAll() {
    return this.service.findAll();
  }

  @Get('spatial-positions/:id')
  findOne(@IdParam(idParamPipe()) id: number) {
    return this.service.findOne(id);
  }

  @Put('spatial-positions/:id')
  update(
    @IdParam(idParamPipe()) id: number,
    @Body() dto: UpdateSpatialPositionDto,
  ) {
    return this.service.update(id, dto);
  }

  @Delete('spatial-positions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@IdParam(idParamPipe()) id: number) {
    return this.service.remove(id);
  }

  @Get('matches/:matchId/board')
  getMatchBoard(@Param('matchId', ParseIntPipe) matchId: number) {
    return this.service.getMatchBoard(matchId);
  }

  @Get('matches/:matchId/positions')
  findByMatch(
    @Param('matchId', ParseIntPipe) matchId: number,
    @Query() query: ListMatchPositionsQueryDto,
  ) {
    return this.service.findByMatch(matchId, query);
  }

  @Post('matches/:matchId/positions')
  recordForMatch(
    @Param('matchId', ParseIntPipe) matchId: number,
    @Body() dto: RecordMatchPositionsDto,
  ) {
    return this.service.recordForMatch(matchId, dto);
  }
}
