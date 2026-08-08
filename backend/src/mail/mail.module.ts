import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { SettingsModule } from '../settings/settings.module';

// Global (like PrismaModule) so any module can inject MailService without
// re-importing.
//
// SettingsModule is imported for the branding catalog that names the sender
// and fills the templates. It pulls in Prisma/AuditLogs/Storage only, so there
// is no cycle back to here.
@Global()
@Module({
  imports: [SettingsModule],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
