import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateBlogPostDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  excerpt?: string;

  // Plate/Slate document: an array of block nodes. Stored verbatim as JSON.
  @IsArray()
  content: unknown[];

  @IsOptional()
  @IsString()
  coverImage?: string;

  // 640px AVIF rendition of the cover (from POST /blog/cover).
  @IsOptional()
  @IsString()
  coverThumb?: string;

  // Category label shown on public cards, e.g. "Study Skills".
  @IsOptional()
  @IsString()
  @MaxLength(40)
  tag?: string;

  // Display byline; free text (contributors aren't always Users).
  @IsOptional()
  @IsString()
  @MaxLength(100)
  author?: string;

  // Hand-picked /blog hero; the page falls back to the latest published post.
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
