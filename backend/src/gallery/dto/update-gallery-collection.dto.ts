import { OmitType, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import { CreateGalleryCollectionDto } from './create-gallery-collection.dto';

// Title/date/order/visibility edits only — changing a Drive-sourced
// collection's folder goes through POST /gallery/collections/:id/drive
// (it needs a fresh Google authorization, not just new field values).
export class UpdateGalleryCollectionDto extends PartialType(
  OmitType(CreateGalleryCollectionDto, ['eventDate'] as const),
) {
  // null clears the event date
  @ValidateIf((o: UpdateGalleryCollectionDto) => o.eventDate != null)
  @IsDateString()
  eventDate?: string | null;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  // URL of one of the collection's photos to feature as the cover
  @IsOptional()
  @IsString()
  coverImageUrl?: string;
}
