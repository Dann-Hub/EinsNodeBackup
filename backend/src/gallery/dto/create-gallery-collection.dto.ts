import { IntersectionType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

// Base fields shared by both collection sources. Collections are always
// created through a source-specific route (Drive picks or Google Photos
// picks) — see CreateDriveCollectionDto / CreatePhotosCollectionDto.
export class CreateGalleryCollectionDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsDateString()
  eventDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

// The image files the admin picked through Google's Picker (drive.file
// grants exactly those files), plus the pending authorization (from
// /gallery/source/drive/authorize) that granted access to them.
export class DriveImportDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  pendingId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @Matches(/^[\w-]{10,}$/, {
    each: true,
    message: 'each fileId must be a Drive file ID',
  })
  fileIds: string[];
}

export class CreateDriveCollectionDto extends IntersectionType(
  CreateGalleryCollectionDto,
  DriveImportDto,
) {}

export class CreatePhotosCollectionDto extends CreateGalleryCollectionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  pendingId: string;
}
