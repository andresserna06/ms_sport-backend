import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VenuesModule } from '../venues/venues.module';
import { TournamentVenuesController } from './controllers/tournament-venues.controller';
import { TournamentVenue } from './entities/tournament-venue.entity';
import { TournamentVenueMapper } from './mappers/tournament-venue.mapper';
import { TOURNAMENT_VENUES_REPOSITORY } from './repositories/tournament-venue.repository';
import { TournamentVenueTypeOrmRepository } from './repositories/tournament-venue.typeorm.repository';
import { TournamentVenuesService } from './services/tournament-venues.service';

@Module({
  imports: [TypeOrmModule.forFeature([TournamentVenue]), VenuesModule],
  controllers: [TournamentVenuesController],
  providers: [
    TournamentVenuesService,
    TournamentVenueMapper,
    {
      provide: TOURNAMENT_VENUES_REPOSITORY,
      useClass: TournamentVenueTypeOrmRepository,
    },
  ],
  exports: [TournamentVenuesService],
})
export class TournamentVenuesModule {}
