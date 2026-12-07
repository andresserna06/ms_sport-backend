import { IsIn, IsNotEmpty, IsString } from 'class-validator';

export class FakePaymentConfirmDto {
  @IsString()
  @IsNotEmpty()
  reference!: string;

  @IsString()
  @IsIn(['APPROVED', 'REJECTED', 'FAILED', 'PENDING'])
  status!: 'APPROVED' | 'REJECTED' | 'FAILED' | 'PENDING';
}
