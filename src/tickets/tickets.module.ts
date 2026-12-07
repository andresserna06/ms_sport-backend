import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FansModule } from '../fans/fans.module';
import { FanPaymentMethodsModule } from '../fan-payment-methods/fan-payment-methods.module';
import { MatchesModule } from '../matches/matches.module';
import { PaymentMethodsModule } from '../payment-methods/payment-methods.module';
import { PaymentsModule } from '../payments/payments.module';
import { SeatingZonesModule } from '../seating-zones/seating-zones.module';
import { FanTicketsController } from './controllers/fan-tickets.controller';
import { MatchTicketsController } from './controllers/match-tickets.controller';
import { TicketsController } from './controllers/tickets.controller';
import { Ticket } from './entities/ticket.entity';
import { TicketMapper } from './mappers/ticket.mapper';
import { TICKETS_REPOSITORY } from './repositories/ticket.repository';
import { TicketTypeOrmRepository } from './repositories/ticket.typeorm.repository';
import { TicketsService } from './services/tickets.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ticket]),
    ConfigModule,
    FansModule,
    MatchesModule,
    SeatingZonesModule,
    FanPaymentMethodsModule,
    PaymentMethodsModule,
    forwardRef(() => PaymentsModule),
  ],
  controllers: [TicketsController, FanTicketsController, MatchTicketsController],
  providers: [
    TicketsService,
    TicketMapper,
    { provide: TICKETS_REPOSITORY, useClass: TicketTypeOrmRepository },
  ],
  exports: [TicketsService],
})
export class TicketsModule {}
