import { IsNotEmpty, IsString } from 'class-validator';

// Mirrors Paystack's own resolve API: GET /bank/resolve?account_number=..&bank_code=..
export class ResolveAccountQueryDto {
  @IsString()
  @IsNotEmpty()
  account_number: string;

  @IsString()
  @IsNotEmpty()
  bank_code: string;
}
