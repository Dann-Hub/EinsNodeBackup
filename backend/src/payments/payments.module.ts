import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { MembersModule } from '../members/members.module'; // <-- Import the module
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { SettingsModule } from '../settings/settings.module';
import { DuesConfigModule } from '../dues-config/dues-config.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { AcademicYearsModule } from '../academic-years/academic-years.module';
import { PaystackModule } from './paystack.module';

@Module({
  imports: [
    PrismaModule,
    AuditLogsModule,
    SettingsModule,
    MembersModule,
    DuesConfigModule,
    DashboardModule,
    AcademicYearsModule,
    PaystackModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService],
})
export class PaymentsModule {}
