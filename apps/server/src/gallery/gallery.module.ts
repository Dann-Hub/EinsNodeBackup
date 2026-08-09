import { Module } from '@nestjs/common';
import { GalleryController } from './gallery.controller';
import { GalleryService } from './gallery.service';
import { PhotosPickerService } from './photos-picker.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { DriveModule } from '../drive/drive.module';
import { GoogleOauthModule } from '../google-oauth/google-oauth.module';

@Module({
  imports: [PrismaModule, AuditLogsModule, DriveModule, GoogleOauthModule],
  controllers: [GalleryController],
  providers: [GalleryService, PhotosPickerService],
})
export class GalleryModule {}
