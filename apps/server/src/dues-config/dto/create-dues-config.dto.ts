import {
  ArrayMinSize,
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
  Max,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FeeBearer, BillType } from '@prisma/client';

// One account's slice of a multi-account bill. sharePercent is the
// account's percentage of the association's net — shares must sum to 100
// (checked in the service, where the whole array is visible).
export class BillSplitAccountDto {
  @IsUUID()
  @IsNotEmpty()
  paymentAccountId: string;

  @IsNumber()
  @IsPositive()
  @Max(100)
  sharePercent: number;
}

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

  // --- NEW FIELD ADDED HERE ---
  // If omitted, Prisma will default this to BillType.GLOBAL
  @IsOptional()
  @IsEnum(BillType)
  type?: BillType;

  // PaymentAccount (Paystack subaccount) the collections settle into.
  // Required on create — unless a multi-account split is given, in which
  // case the split's first entry becomes the primary account server-side.
  // PartialType keeps it optional on update, where an omitted value leaves
  // the existing account unchanged.
  @ValidateIf((o: CreateDuesConfigDto) => !o.splitAccounts?.length)
  @IsUUID()
  @IsNotEmpty()
  paymentAccountId: string;

  // Who covers the online-payment charges. Omitted = ASSOCIATION (fees come
  // out of the configured amount, today's behavior). MEMBER grosses the
  // payer's total up so the association nets the configured amount.
  @IsOptional()
  @IsEnum(FeeBearer)
  feeBearer?: FeeBearer;

  // Multi-account settlement: 2+ accounts each taking sharePercent of the
  // association's net (Paystack dynamic split at charge time). Omitted or
  // empty = ordinary single-account bill via paymentAccountId.
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => BillSplitAccountDto)
  splitAccounts?: BillSplitAccountDto[];
}
