import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { GoogleOauthService } from './google-oauth.service';

@Module({
  imports: [ConfigModule],
  providers: [GoogleOauthService],
  // Exported so DriveService can refresh per-collection tokens and the
  // gallery can run its authorize/callback flow.
  exports: [GoogleOauthService],
})
export class GoogleOauthModule {}
