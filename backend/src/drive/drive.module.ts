import { Module } from '@nestjs/common';
import { DriveService } from './drive.service';
import { GoogleOauthModule } from '../google-oauth/google-oauth.module';

@Module({
  imports: [GoogleOauthModule],
  providers: [DriveService],
  exports: [DriveService],
})
export class DriveModule {}
