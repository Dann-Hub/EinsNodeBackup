import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { PermissionsGuard } from './auth/permissions.guard';
import { PermissionsModule } from './auth/permissions.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { MailModule } from './mail/mail.module';
import { StorageModule } from './storage/storage.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { AuthModule } from './auth/auth.module';
import { AcademicYearsModule } from './academic-years/academic-years.module';
import { AnnouncementsModule } from './announcements/announcements.module';
import { BlogModule } from './blog/blog.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DuesConfigModule } from './dues-config/dues-config.module';
import { EventsModule } from './events/events.module';
import { ExecutivesModule } from './executives/executives.module';
import { GalleryModule } from './gallery/gallery.module';
import { GoogleOauthModule } from './google-oauth/google-oauth.module';
import { HomeModule } from './home/home.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { OpportunitiesModule } from './opportunities/opportunities.module';
import { SpotlightsModule } from './spotlights/spotlights.module';
import { MembersModule } from './members/members.module';
import { PaymentAccountsModule } from './payment-accounts/payment-accounts.module';
import { PaymentsModule } from './payments/payments.module';
import { PositionsModule } from './positions/positions.module';
import { ProgrammesModule } from './programmes/programmes.module';
import { ReportsModule } from './reports/reports.module';
import { SettingsModule } from './settings/settings.module';
import { UsersModule } from './users/users.module';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    // 1. Configuration
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    // 2. Core / Infrastructure
    PrismaModule,
    MailModule,
    StorageModule,
    AuthModule,
    PermissionsModule,
    AuditLogsModule,
    // Registers the rate-limiting service; only enforced on routes that
    // opt in with @UseGuards(ThrottlerGuard) + @Throttle(...) — nothing
    // global here, so existing routes are unaffected.
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 20 }]),
    // 3. Feature Modules (Alphabetical Order)
    AcademicYearsModule,
    AnnouncementsModule,
    BlogModule,
    DashboardModule,
    DuesConfigModule,
    EventsModule,
    ExecutivesModule,
    GalleryModule,
    GoogleOauthModule,
    HomeModule,
    NewsletterModule,
    OpportunitiesModule,
    SpotlightsModule,
    MembersModule,
    PaymentAccountsModule,
    PaymentsModule,
    PositionsModule,
    ProgrammesModule,
    ReportsModule,
    SettingsModule,
    UsersModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Deny-by-default: every route requires a valid JWT unless explicitly
    // marked @Public(). Registration order matters — JwtAuthGuard must run
    // first so request.user is populated for the role/permission checks.
    // RolesGuard enforces the role-gated (admin-only) surface via @Roles();
    // PermissionsGuard enforces the position-permission catalog via @Can().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
