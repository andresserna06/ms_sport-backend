import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { VenuesModule } from './venues/venues.module';
import { SeatingZonesModule } from './seating-zones/seating-zones.module';
import { TournamentVenuesModule } from './tournament-venues/tournament-venues.module';
import { FansModule } from './fans/fans.module';
import { FanTeamsModule } from './fan-teams/fan-teams.module';
import { PaymentMethodsModule } from './payment-methods/payment-methods.module';
import { FanPaymentMethodsModule } from './fan-payment-methods/fan-payment-methods.module';
import { TicketsModule } from './tickets/tickets.module';
import { BetsModule } from './bets/bets.module';
import { BallsModule } from './balls/balls.module';
import { SpatialPositionsModule } from './spatial-positions/spatial-positions.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MatchesModule } from './matches/matches.module';
import { FinalModule } from './phases/final/final.module';
import { GroupModule } from './phases/group/group.module';
import { PhasesModule } from './phases/base/phases.module';
import { TournamentsModule } from './tournaments/tournaments.module';
import { TeamsModule } from './teams/teams.module';
import { SportsModule } from './sports/sports.module';
import { TeamSportsModule } from './team-sports/team-sports.module';
import { SkillsModule } from './skills/skills.module';
import { PlayersModule } from './players/players.module';
import { PlayerSkillsModule } from './player-skills/player-skills.module';
import { PlayerContractsModule } from './player-contracts/player-contracts.module';
import { PlayerProfileModule } from './player-profile/player-profile.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ScoringEventsModule } from './scoring-events/scoring-events.module';
import { RegistrationsModule } from './registrations/registrations.module';
import { AuthorizationModule } from './authorization/authorization.module';
import { ChatModule } from './chat/chat.module';
import { RemotePermissionGuard } from './authorization/guards/remote-permission.guard';

@Module({
  imports: [
    AuthorizationModule,
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'mysql' as const,
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USER'),
        password: configService.get<string>('DB_PASS'),
        database: configService.get<string>('DB_NAME'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        // Schema changes are applied only through migrations (src/migrations).
        synchronize: false,
        // Compiled migrations only (dist has .d.ts files too). In Docker they
        // run on start-up (DB_MIGRATIONS_RUN=true); locally, npm run migration:run.
        migrations: [__dirname + '/migrations/*.js'],
        migrationsRun: configService.get<string>('DB_MIGRATIONS_RUN') === 'true',
      }),
    }),
    MatchesModule,
    PhasesModule,
    GroupModule,
    FinalModule,
    TournamentsModule,
    TeamsModule,
    SportsModule,
    TeamSportsModule,
    SkillsModule,
    PlayersModule,
    PlayerSkillsModule,
    PlayerContractsModule,
    PlayerProfileModule,
    NotificationsModule,
    ScoringEventsModule,
    RegistrationsModule,
    VenuesModule,
    SeatingZonesModule,
    TournamentVenuesModule,
    FansModule,
    FanTeamsModule,
    PaymentMethodsModule,
    FanPaymentMethodsModule,
    TicketsModule,
    BetsModule,
    BallsModule,
    SpatialPositionsModule,
    ChatModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: RemotePermissionGuard,
    },
  ],
})
export class AppModule {}
