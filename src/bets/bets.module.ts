import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthenticationModule } from '../authentication/authentication.module';
import { FansModule } from '../fans/fans.module';
import { FanPaymentMethodsModule } from '../fan-payment-methods/fan-payment-methods.module';
import { Match } from '../matches/entities/match.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentMethodsModule } from '../payment-methods/payment-methods.module';
import { PaymentsModule } from '../payments/payments.module';
import { BetsController } from './controllers/bets.controller';
import { MatchBetsController } from './controllers/match-bets.controller';
import { MatchOddsController } from './controllers/match-odds.controller';
import { Bet } from './entities/bet.entity';
import { MatchOdds } from './entities/match-odds.entity';
import { BetMapper } from './mappers/bet.mapper';
import { MatchOddsMapper } from './mappers/match-odds.mapper';
import { BET_SETTLER } from './ports/bet-settler.port';
import { BET_MATCH_READER } from './repositories/bet-match-reader.port';
import { BetMatchReaderTypeOrmAdapter } from './repositories/bet-match-reader.typeorm.adapter';
import { BETS_REPOSITORY } from './repositories/bet.repository';
import { BetTypeOrmRepository } from './repositories/bet.typeorm.repository';
import { MATCH_ODDS_REPOSITORY } from './repositories/match-odds.repository';
import { MatchOddsTypeOrmRepository } from './repositories/match-odds.typeorm.repository';
import { BetPaymentService } from './services/bet-payment.service';
import { BetSettlementService } from './services/bet-settlement.service';
import { BetsService } from './services/bets.service';
import { MatchOddsService } from './services/match-odds.service';

// HU-GC-11: bets on matches, match odds, payment of bets and settlement.
@Module({
  imports: [
    TypeOrmModule.forFeature([Bet, MatchOdds, Match]),
    AuthenticationModule,
    FanPaymentMethodsModule,
    FansModule,
    NotificationsModule,
    PaymentMethodsModule,
    // payments -> tickets -> matches -> bets is a cycle.
    forwardRef(() => PaymentsModule),
  ],
  controllers: [BetsController, MatchBetsController, MatchOddsController],
  providers: [
    BetsService,
    MatchOddsService,
    BetSettlementService,
    BetPaymentService,
    BetMapper,
    MatchOddsMapper,
    { provide: BETS_REPOSITORY, useClass: BetTypeOrmRepository },
    { provide: MATCH_ODDS_REPOSITORY, useClass: MatchOddsTypeOrmRepository },
    { provide: BET_MATCH_READER, useClass: BetMatchReaderTypeOrmAdapter },
    { provide: BET_SETTLER, useExisting: BetSettlementService },
  ],
  exports: [BetsService, BET_SETTLER],
})
export class BetsModule {}
