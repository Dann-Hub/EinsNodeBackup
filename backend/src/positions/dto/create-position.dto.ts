import { IsOptional, IsString, IsNotEmpty, Length } from 'class-validator';
import { Transform } from 'class-transformer';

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
}
