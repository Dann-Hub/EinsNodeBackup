import { Module } from '@nestjs/common';
import { DuesConfigService } from './dues-config.service';
import { DuesConfigController } from './dues-config.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingsModule } from '../settings/settings.module';
import { DashboardModule } from '../dashboard/dashboard.module';

@Module({
  imports: [PrismaModule, SettingsModule, DashboardModule],
  providers: [DuesConfigService],
  controllers: [DuesConfigController],
  exports: [DuesConfigService],
})
export class DuesConfigModule {}
