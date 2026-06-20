import {
  IsNumber,
  IsNotEmpty,
  IsPositive,
  Min,
  IsString,
} from 'class-validator';

export class CreateDuesConfigDto {
  @IsString()
  @IsNotEmpty()
  year: string; // Expected format: "2025/2026" or "2025"

  @IsNumber()
  @IsPositive()
  newMemberDues: number;

  @IsNumber()
  @IsPositive()
  continuingMemberDues: number;

  @IsNumber()
  @Min(0)
  membershipCardFee: number;

  @IsNumber()
  @Min(0)
  tshirtFee: number;
}
