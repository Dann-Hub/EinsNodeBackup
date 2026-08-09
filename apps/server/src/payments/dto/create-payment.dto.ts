import {
  IsNumber,
  IsOptional,
  IsString,
  IsNotEmpty,
  IsPositive,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePaymentDto {
  @IsString()
  @IsNotEmpty()
  memberIdentifier: string;

  @IsString()
  @IsNotEmpty()
  academicYear: string;

  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  amount: number;

  @IsString() // Changed from IsEnum
  @IsNotEmpty()
  paymentType: string;

  @IsString() // Changed from IsEnum
  @IsNotEmpty()
  paymentMethod: string;

  @IsOptional() // Changed to Optional per requirements
  @IsString()
  paymentChannel?: string;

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
