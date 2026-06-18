import {
  PaymentChannel,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
} from '@prisma/client';

import { IsEnum, IsOptional, IsString } from 'class-validator';

export class PaymentFilterDto {
  @IsOptional()
  @IsEnum(PaymentType)
  paymentType?: PaymentType;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsOptional()
  @IsEnum(PaymentChannel)
  paymentChannel?: PaymentChannel;

  @IsOptional()
  @IsString()
  memberId?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsString()
  search?: string;

  page?: number;
  limit?: number;
}
