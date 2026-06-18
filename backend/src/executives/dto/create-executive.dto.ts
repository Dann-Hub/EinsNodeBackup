import { IsBoolean, IsDateString, IsOptional, IsUUID } from 'class-validator';

export class CreateExecutiveDto {
  @IsUUID()
  memberId: string;

  @IsUUID()
  positionId: string;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsBoolean()
  isCurrent?: boolean;
}
