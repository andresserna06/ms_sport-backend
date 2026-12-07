import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ticket } from '../tickets/entities/ticket.entity';
import { VenuesModule } from '../venues/venues.module';
import { SeatingZonesController } from './controllers/seating-zones.controller';
import { VenueSeatingZonesController } from './controllers/venue-seating-zones.controller';
import { SeatingZone } from './entities/seating-zone.entity';
import { SeatingZoneMapper } from './mappers/seating-zone.mapper';
import { SEATING_ZONES_REPOSITORY } from './repositories/seating-zone.repository';
import { SeatingZoneTypeOrmRepository } from './repositories/seating-zone.typeorm.repository';
import { SeatingZonesService } from './services/seating-zones.service';

@Module({
  imports: [TypeOrmModule.forFeature([SeatingZone, Ticket]), VenuesModule],
  controllers: [SeatingZonesController, VenueSeatingZonesController],
  providers: [
    SeatingZonesService,
    SeatingZoneMapper,
    {
      provide: SEATING_ZONES_REPOSITORY,
      useClass: SeatingZoneTypeOrmRepository,
    },
  ],
  exports: [SeatingZonesService],
})
export class SeatingZonesModule {}
