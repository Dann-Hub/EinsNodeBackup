import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsNotEmpty,
  IsPositive,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PaymentChannel,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
} from '@prisma/client';

export class CreatePaymentDto {
  @IsString()
  @IsNotEmpty()
  memberId: string;

  @Type(() => Number)
  @IsNumber()
  @IsPositive({ message: 'Payment amount must be greater than zero' })
  amount: number;

  @IsEnum(PaymentType)
  @IsNotEmpty()
  paymentType: PaymentType;

  @IsEnum(PaymentMethod)
  @IsNotEmpty()
  paymentMethod: PaymentMethod;

  @IsEnum(PaymentStatus)
  @IsNotEmpty()
  paymentStatus: PaymentStatus;

  @IsEnum(PaymentChannel)
  @IsNotEmpty()
  paymentChannel: PaymentChannel;

  @IsOptional()
  @IsString()
  purpose?: string;

  @IsOptional()
  @IsString()
  receiptNumber?: string;

  @IsOptional()
  @IsString()
  transactionReference?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
