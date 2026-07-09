import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { AuthModule } from './auth/auth.module';
import { AcademicYearsModule } from './academic-years/academic-years.module';
import { AnnouncementsModule } from './announcements/announcements.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DuesConfigModule } from './dues-config/dues-config.module';
import { EventsModule } from './events/events.module';
import { ExecutivesModule } from './executives/executives.module';
import { HomeModule } from './home/home.module';
import { MembersModule } from './members/members.module';
import { PaymentsModule } from './payments/payments.module';
import { PositionsModule } from './positions/positions.module';
import { ReportsModule } from './reports/reports.module';
import { SettingsModule } from './settings/settings.module';
import { UsersModule } from './users/users.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';

@Module({
  imports: [
    // 1. Configuration
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    // 2. Core / Infrastructure
    PrismaModule,
    AuthModule,
    AuditLogsModule,
    // Registers the rate-limiting service; only enforced on routes that
    // opt in with @UseGuards(ThrottlerGuard) + @Throttle(...) — nothing
    // global here, so existing routes are unaffected.
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 20 }]),
    // 3. Feature Modules (Alphabetical Order)
    AcademicYearsModule,
    AnnouncementsModule,
    DashboardModule,
    DuesConfigModule,
    EventsModule,
    ExecutivesModule,
    HomeModule,
    MembersModule,
    PaymentsModule,
    PositionsModule,
    ReportsModule,
    SettingsModule,
    UsersModule,
    ScheduleModule.forRoot(),
    ServeStaticModule.forRoot({
      // Use process.cwd() instead of __dirname
      rootPath: join(process.cwd(), 'uploads'),
      serveRoot: '/uploads',
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
