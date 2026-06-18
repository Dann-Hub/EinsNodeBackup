import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import {
  PaymentChannel,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
} from '@prisma/client';

export class CreatePaymentDto {
  @IsString()
  memberId: string;

  @Type(() => Number)
  @IsNumber()
  amount: number;

  @IsEnum(PaymentType)
  paymentType: PaymentType;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @IsEnum(PaymentStatus)
  paymentStatus: PaymentStatus;

  @IsEnum(PaymentChannel)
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
