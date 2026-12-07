import { Logger, Module, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TicketsModule } from '../tickets/tickets.module';
import { EpaycoWebhookController } from './controllers/epayco-webhook.controller';
import { FakePaymentController } from './controllers/fake-payment.controller';
import { PaymentsController } from './controllers/payments.controller';
import { EpaycoPaymentGateway } from './gateways/epayco-payment.gateway';
import { EpaycoSignatureService } from './gateways/epayco-signature.service';
import { FakePaymentGateway } from './gateways/fake-payment.gateway';
import { PAYMENT_GATEWAY } from './ports/payment-gateway.port';
import { PaymentWebhookService } from './services/payment-webhook.service';
import { PaymentsService } from './services/payments.service';

@Module({
  imports: [ConfigModule, forwardRef(() => TicketsModule)],
  controllers: [EpaycoWebhookController, FakePaymentController, PaymentsController],
  providers: [
    EpaycoSignatureService,
    EpaycoPaymentGateway,
    FakePaymentGateway,
    PaymentWebhookService,
    PaymentsService,
    {
      provide: PAYMENT_GATEWAY,
      useFactory: (
        config: ConfigService,
        epayco: EpaycoPaymentGateway,
        fake: FakePaymentGateway,
      ) => {
        const provider = (config.get<string>('PAYMENT_GATEWAY_PROVIDER') ?? 'fake').trim().toLowerCase();
        const selected = provider === 'epayco' ? epayco : fake;
        Logger.log(`Payment gateway provider selected: ${provider === 'epayco' ? 'epayco' : 'fake'}`, 'PaymentsModule');
        return selected;
      },
      inject: [ConfigService, EpaycoPaymentGateway, FakePaymentGateway],
    },
  ],
  exports: [PAYMENT_GATEWAY, PaymentWebhookService, PaymentsService],
})
export class PaymentsModule {}
