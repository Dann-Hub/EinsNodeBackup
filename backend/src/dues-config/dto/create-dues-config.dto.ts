import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';
import { FeeBearer } from '@prisma/client';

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

  // PaymentAccount (Paystack subaccount) the collections settle into.
  // Required on create; PartialType keeps it optional on update, where an
  // omitted value leaves the existing account unchanged.
  @IsUUID()
  @IsNotEmpty()
  paymentAccountId: string;

  // Who covers the online-payment charges. Omitted = ASSOCIATION (fees come
  // out of the configured amount, today's behavior). MEMBER grosses the
  // payer's total up so the association nets the configured amount.
  @IsOptional()
  @IsEnum(FeeBearer)
  feeBearer?: FeeBearer;
}
