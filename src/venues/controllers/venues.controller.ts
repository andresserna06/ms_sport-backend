import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import { CreateVenueDto } from '../dtos/create-venue.dto';
import { ListSubVenuesQueryDto } from '../dtos/list-sub-venues-query.dto';
import { ListVenuesQueryDto } from '../dtos/list-venues-query.dto';
import { UpdateVenueDto } from '../dtos/update-venue.dto';
import { VenuesService } from '../services/venues.service';

@Controller('venues')
export class VenuesController {
  constructor(private readonly service: VenuesService) {}

  @Post()
  create(@Body() dto: CreateVenueDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll(@Query() query: ListVenuesQueryDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  findOne(@IdParam(idParamPipe()) id: number) {
    return this.service.findOne(id);
  }

  @Get(':id/subvenues')
  findSubVenues(
    @IdParam(idParamPipe()) id: number,
    @Query() query: ListSubVenuesQueryDto,
  ) {
    return this.service.findSubVenues(id, query);
  }

  @Put(':id')
  update(@IdParam(idParamPipe()) id: number, @Body() dto: UpdateVenueDto) {
    return this.service.update(id, dto);
  }

  @Patch(':id/deactivate')
  deactivate(@IdParam(idParamPipe()) id: number) {
    return this.service.deactivate(id);
  }

  @Patch(':id/activate')
  activate(@IdParam(idParamPipe()) id: number) {
    return this.service.activate(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@IdParam(idParamPipe()) id: number) {
    return this.service.remove(id);
  }
}
