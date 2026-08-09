import { OpportunityCategory } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class CreateOpportunityDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsEnum(OpportunityCategory)
  category: OpportunityCategory;

  // Offering organization ("GNPC Foundation") — shown under the card title.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  org?: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsOptional()
  @IsDateString()
  deadline?: string;

  @IsOptional()
  @IsUrl()
  link?: string;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
