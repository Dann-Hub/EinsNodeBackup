import { OmitType, PartialType } from '@nestjs/swagger';
import { IsUUID, ValidateIf } from 'class-validator';
import { CreateGalleryItemDto } from './create-gallery-item.dto';

export class UpdateGalleryItemDto extends PartialType(
  OmitType(CreateGalleryItemDto, ['collectionId'] as const),
) {
  // null detaches the photo from its collection
  @ValidateIf((o: UpdateGalleryItemDto) => o.collectionId != null)
  @IsUUID()
  collectionId?: string | null;
}
