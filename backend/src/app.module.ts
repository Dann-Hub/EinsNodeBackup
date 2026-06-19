import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { MembersModule } from './members/members.module';
import { PaymentsModule } from './payments/payments.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PositionsModule } from './positions/positions.module';
import { ExecutivesModule } from './executives/executives.module';
import { AnnouncementsModule } from './announcements/announcements.module';
import { EventsModule } from './events/events.module';
import { ReportsModule } from './reports/reports.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { SettingsModule } from './settings/settings.module';
import { DuesConfigModule } from './dues-config/dues-config.module';
import { AcademicYearsModule } from './academic-years/academic-years.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    DuesConfigModule,
    SettingsModule,
    PrismaModule,
    AuthModule,
    UsersModule,
    MembersModule,
    PaymentsModule,
    DashboardModule,
    PositionsModule,
    ExecutivesModule,
    AnnouncementsModule,
    EventsModule,
    ReportsModule,
    AuditLogsModule,
    SettingsModule,
    DuesConfigModule,
    AcademicYearsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
