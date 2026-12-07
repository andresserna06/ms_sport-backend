import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EpaycoPaymentGateway } from './gateways/epayco-payment.gateway';
import { EpaycoSignatureService } from './gateways/epayco-signature.service';
import { FakePaymentGateway } from './gateways/fake-payment.gateway';
import { PAYMENT_GATEWAY } from './ports/payment-gateway.port';

@Module({
  imports: [ConfigModule],
  providers: [
    EpaycoSignatureService,
    EpaycoPaymentGateway,
    FakePaymentGateway,
    {
      provide: PAYMENT_GATEWAY,
      useFactory: (
        config: ConfigService,
        epayco: EpaycoPaymentGateway,
        fake: FakePaymentGateway,
      ) => (config.get<string>('PAYMENT_GATEWAY_PROVIDER') === 'fake' ? fake : epayco),
      inject: [ConfigService, EpaycoPaymentGateway, FakePaymentGateway],
    },
  ],
  exports: [PAYMENT_GATEWAY],
})
export class PaymentsModule {}
