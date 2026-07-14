import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { GoogleOauthService } from './google-oauth.service';

@Module({
  imports: [ConfigModule],
  providers: [GoogleOauthService],
  // Exported so the gallery can run its authorize/callback flow and
  // refresh a pending import's access token mid-import.
  exports: [GoogleOauthService],
})
export class GoogleOauthModule {}
