import { IsNumber, IsNotEmpty, IsUUID, IsPositive, Min } from 'class-validator';

export class CreateDuesConfigDto {
  @IsUUID()
  @IsNotEmpty()
  academicYearId: string;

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
