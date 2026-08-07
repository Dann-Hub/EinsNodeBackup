import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum DebtType {
  ALL = 'ALL',
  PARTIAL = 'PARTIAL',
  NONE = 'NONE',
}

// GET /payments/debtors previously took an inline object type on @Query(),
// which Nest's ValidationPipe skips entirely (it declines to validate a bare
// `Object` metatype), so raw query strings reached the service — a missing
// academicYear became a 500 and a negative page produced a slice counted from
// the end of the result set.
export class DebtorQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  academicYear: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  paymentType: string;

  @IsOptional()
  @IsEnum(DebtType)
  debtType?: DebtType;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  level?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  programme?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 20;
}
