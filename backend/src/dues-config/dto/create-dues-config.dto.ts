import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';

// Matches the academic-level options offered on the member forms.
export const BILL_LEVEL_OPTIONS = ['100', '200', '300', '400', '500'];

export class CreateDuesConfigDto {
  @IsString()
  @IsNotEmpty()
  itemName: string; // e.g., "Membership Dues", "Building Fund", "ID Card"

  @IsNumber()
  @IsPositive()
  @IsNotEmpty()
  amount: number; // Changed to number to match @IsNumber()

  // Which academic levels the bill applies to. Empty/omitted = all levels.
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(BILL_LEVEL_OPTIONS, { each: true })
  levels?: string[];

  // PaymentAccount id the collections settle into. Null/omitted = main
  // Paystack balance. (@IsOptional also lets an explicit null through, which
  // the update path uses to detach an account.)
  @IsOptional()
  @IsUUID()
  paymentAccountId?: string | null;
}
