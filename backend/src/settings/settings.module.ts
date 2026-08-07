import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { BrandingController } from './branding.controller';
import { SettingsService } from './settings.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [PrismaModule, AuditLogsModule, StorageModule],
  controllers: [SettingsController, BrandingController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
