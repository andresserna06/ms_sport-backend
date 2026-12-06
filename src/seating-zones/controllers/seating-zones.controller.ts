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
import { toBoolean } from '../../common/transformers/query-transformers';
import { CreateSeatingZoneDto } from '../dtos/create-seating-zone.dto';
import { UpdateSeatingZoneDto } from '../dtos/update-seating-zone.dto';
import { SeatingZonesService } from '../services/seating-zones.service';

@Controller('seating-zones')
export class SeatingZonesController {
  constructor(private readonly service: SeatingZonesService) {}

  @Post()
  create(@Body() dto: CreateSeatingZoneDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll(
    @Query('venueId') venueId?: string,
    @Query('active') active?: string,
    @Query('all') all?: string,
  ) {
    return this.service.findAll({
      venueId: venueId !== undefined ? Number(venueId) : undefined,
      active: active !== undefined ? toBoolean({ value: active }) as boolean : undefined,
      all: all !== undefined ? toBoolean({ value: all }) as boolean : undefined,
    });
  }

  @Get(':id')
  findOne(@IdParam(idParamPipe()) id: number) {
    return this.service.findOne(id);
  }

  @Put(':id')
  update(
    @IdParam(idParamPipe()) id: number,
    @Body() dto: UpdateSeatingZoneDto,
  ) {
    return this.service.update(id, dto);
  }

  @Patch(':id/activate')
  activate(@IdParam(idParamPipe()) id: number) {
    return this.service.activate(id);
  }

  @Patch(':id/deactivate')
  deactivate(@IdParam(idParamPipe()) id: number) {
    return this.service.deactivate(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@IdParam(idParamPipe()) id: number) {
    return this.service.remove(id);
  }
}
