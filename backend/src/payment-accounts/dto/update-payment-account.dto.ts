import { IsBoolean, IsOptional, IsString } from 'class-validator';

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
}
