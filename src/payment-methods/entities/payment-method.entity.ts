import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { FanPaymentMethod } from '../../fan-payment-methods/entities/fan-payment-method.entity';
import { PaymentMethodType } from './payment-method-type.enum';

@Entity('payment_methods')
@Index('UQ_payment_methods_type', ['type'], { unique: true })
export class PaymentMethod {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'enum', enum: PaymentMethodType, name: 'type' })
  type!: PaymentMethodType;

  @OneToMany(
    () => FanPaymentMethod,
    (fanPaymentMethod) => fanPaymentMethod.paymentMethod,
  )
  fanPaymentMethods?: Relation<FanPaymentMethod[]>;
}
