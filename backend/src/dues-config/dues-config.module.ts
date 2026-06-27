import { Module } from '@nestjs/common';
import { DuesConfigService } from './dues-config.service';
import { DuesConfigController } from './dues-config.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingsModule } from '../settings/settings.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { AcademicYearsModule } from '../academic-years/academic-years.module';

@Module({
  imports: [
    PrismaModule,
    SettingsModule,
    DashboardModule,
    AuditLogsModule,
    AcademicYearsModule,
  ],
  providers: [DuesConfigService],
  controllers: [DuesConfigController],
  exports: [DuesConfigService],
})
export class DuesConfigModule {}
