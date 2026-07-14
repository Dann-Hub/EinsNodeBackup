import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { GoogleOauthController } from './google-oauth.controller';
import { GoogleOauthService } from './google-oauth.service';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';

@Module({
  imports: [ConfigModule, AuditLogsModule],
  controllers: [GoogleOauthController],
  providers: [GoogleOauthService],
  // Exported so Drive upload code can mint access tokens for the
  // connected account (the read path stays on the service account).
  exports: [GoogleOauthService],
})
export class GoogleOauthModule {}
