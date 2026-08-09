import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

export class UpdatePaymentAccountDto {
  @IsOptional()
  @IsString()
  businessName?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  settlementBank?: string; // Paystack code for the Ghana mobile-money network (e.g. "MTN") or GhIPSS bank

  // The stored human-readable label must change together with the bank code,
  // so it's required whenever settlementBank is sent.
  @ValidateIf(
    (dto: UpdatePaymentAccountDto) => dto.settlementBank !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  bankName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  accountNumber?: string;
}
