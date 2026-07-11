import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsNotEmpty,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { PERMISSIONS } from '../../auth/permissions';

export class CreatePositionDto {
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  @IsNotEmpty()
  @IsString()
  @Length(2, 100)
  title: string;

  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  @Length(0, 500)
  description?: string;

  // Must come from the code-defined catalog; an empty list is a valid
  // display-only position (e.g. course reps).
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsIn(PERMISSIONS, { each: true })
  permissions?: string[];
}
