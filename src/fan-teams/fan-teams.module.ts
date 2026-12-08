import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FansModule } from '../fans/fans.module';
import { TeamsModule } from '../teams/teams.module';
import { FanTeamsController } from './controllers/fan-teams.controller';
import { FanTeam } from './entities/fan-team.entity';
import { FanTeamMapper } from './mappers/fan-team.mapper';
import { FAN_TEAMS_REPOSITORY } from './repositories/fan-team.repository';
import { FanTeamTypeOrmRepository } from './repositories/fan-team.typeorm.repository';
import { FanTeamsService } from './services/fan-teams.service';

@Module({
  imports: [TypeOrmModule.forFeature([FanTeam]), FansModule, TeamsModule],
  controllers: [FanTeamsController],
  providers: [
    FanTeamsService,
    FanTeamMapper,
    { provide: FAN_TEAMS_REPOSITORY, useClass: FanTeamTypeOrmRepository },
  ],
  exports: [FanTeamsService],
})
export class FanTeamsModule {}
