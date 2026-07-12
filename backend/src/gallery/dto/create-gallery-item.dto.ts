import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateGalleryItemDto {
  @IsString()
  @IsNotEmpty()
  caption: string;

  // Multipart form fields arrive as strings, so coerce before validating
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsUUID()
  collectionId?: string;
}
