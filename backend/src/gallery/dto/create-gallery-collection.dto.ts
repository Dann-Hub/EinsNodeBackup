import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateGalleryCollectionDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  // Google Drive folder link (or bare folder ID) holding the photos. The
  // folder must be shared with the backend's service account.
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  driveFolder: string;

  @IsOptional()
  @IsDateString()
  eventDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}
