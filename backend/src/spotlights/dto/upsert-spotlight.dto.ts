import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpsertSpotlightDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  title: string;

  // Bio/blurb text; paragraphs separated by blank lines
  @IsString()
  @IsNotEmpty()
  body: string;

  // Full-length message (drives the public patron's-message page);
  // paragraphs separated by blank lines. Null clears it.
  @IsOptional()
  @IsString()
  message?: string | null;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
