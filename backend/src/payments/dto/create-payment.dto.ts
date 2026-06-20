import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsNotEmpty,
  IsPositive,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentChannel, PaymentMethod, PaymentType } from '@prisma/client';

export class CreatePaymentDto {
  // --- REPLACED: memberId, indexNumber, and referenceNumber ---
  @IsString()
  @IsNotEmpty()
  memberIdentifier: string;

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
