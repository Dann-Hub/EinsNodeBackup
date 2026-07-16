import { IntersectionType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

// Base fields shared by every collection source. Used directly by
// POST /gallery/collections (device uploads); the Google-sourced routes
// extend it — see CreateDriveCollectionDto / CreatePhotosCollectionDto.
export class CreateGalleryCollectionDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  // Public filter tab ("Events", "Outreach", "Socials", "Ceremonies") — the
  // admin UI offers a predefined list, but the API accepts any short label.
  @IsOptional()
  @IsString()
  @MaxLength(40)
  category?: string;

  @IsOptional()
  @IsDateString()
  eventDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

// The Drive folder the admin picked through Google's Picker, plus the
// pending authorization (from /gallery/source/drive/authorize) that
// granted access to it.
export class DriveSourceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  pendingId: string;

  @Matches(/^[\w-]{10,}$/, { message: 'driveFolderId is not a Drive ID' })
  driveFolderId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  driveFolderName: string;
}

export class CreateDriveCollectionDto extends IntersectionType(
  CreateGalleryCollectionDto,
  DriveSourceDto,
) {}

export class CreatePhotosCollectionDto extends CreateGalleryCollectionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  pendingId: string;
}
