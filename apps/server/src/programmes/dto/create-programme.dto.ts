import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateProgrammeDto {
  @Transform(trim)
  @IsNotEmpty()
  @IsString()
  @Length(2, 150)
  name: string;

  // Optional: not every association groups its programmes into departments.
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(0, 150)
  department?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
