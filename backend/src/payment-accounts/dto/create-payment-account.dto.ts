import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreatePaymentAccountDto {
  @IsString()
  @IsNotEmpty()
  businessName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @IsNotEmpty()
  settlementBank: string; // Paystack bank code for the Ghana mobile-money network, e.g. "MTN"

  @IsString()
  @IsNotEmpty()
  bankName: string; // human-readable label, taken from the /payment-accounts/banks dropdown

  @IsString()
  @IsNotEmpty()
  accountNumber: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  percentageCharge: number;
}
