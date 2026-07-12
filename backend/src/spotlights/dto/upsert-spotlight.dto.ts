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

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
