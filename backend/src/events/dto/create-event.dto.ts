import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateEventDto {
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  @IsNotEmpty()
  @IsString()
  @Length(3, 100)
  title: string;

  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  @Length(0, 500)
  description?: string;

  // Card eyebrow label ("Symposium", "Workshop", …) — the admin UI offers a
  // predefined list, but the API accepts any short label.
  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  @Length(0, 40)
  category?: string;

  // Short blurb for public cards; falls back to description when absent.
  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  @Length(0, 200)
  excerpt?: string;

  @IsOptional()
  @Transform(
    ({ value }) =>
      (typeof value === 'string' ? value.trim() : value) as string | undefined,
  )
  @IsString()
  venue?: string;

  @IsDateString()
  @IsNotEmpty()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}
