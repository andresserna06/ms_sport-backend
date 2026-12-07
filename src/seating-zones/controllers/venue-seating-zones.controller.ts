import { Controller, Get, Query } from '@nestjs/common';
import { IdParam } from '../../common/decorators/id-param.decorator';
import { idParamPipe } from '../../common/pipes/id-param.pipe';
import { toBoolean } from '../../common/transformers/query-transformers';
import { SeatingZonesService } from '../services/seating-zones.service';

@Controller('venues/:venueId/seating-zones')
export class VenueSeatingZonesController {
  constructor(private readonly service: SeatingZonesService) {}

  @Get()
  findByVenue(
    @IdParam('venueId', idParamPipe()) venueId: number,
    @Query('active') active?: string,
    @Query('all') all?: string,
  ) {
    return this.service.findByVenue(venueId, {
      active: active !== undefined ? (toBoolean({ value: active }) as boolean) : undefined,
      all: all !== undefined ? (toBoolean({ value: all }) as boolean) : undefined,
    });
  }
}
