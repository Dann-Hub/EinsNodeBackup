import { IsNumber, IsString } from 'class-validator';

export class CreateDuesConfigDto {
  @IsString()
  academicYearId: string;

  @IsNumber()
  newMemberDues: number;

  @IsNumber()
  continuingMemberDues: number;

  @IsNumber()
  membershipCardFee: number;

  @IsNumber()
  tshirtFee: number;
}
