import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreatePaymentAccountDto {
  @IsString()
  @IsNotEmpty()
  businessName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @IsNotEmpty()
  settlementBank: string; // Paystack code for the Ghana mobile-money network (e.g. "MTN") or GhIPSS bank

  @IsString()
  @IsNotEmpty()
  bankName: string; // human-readable label, taken from the /payment-accounts/banks dropdown

  @IsString()
  @IsNotEmpty()
  accountNumber: string;
}
