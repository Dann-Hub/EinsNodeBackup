import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Patch,
  Post,
  UseGuards,
  Res,
} from '@nestjs/common';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import type { Response } from 'express';
import { JwtAuthGuard } from './jwt-auth.guard';
import { Public } from './public.decorator';
import { CurrentUser } from './current-user.decorator';
import type { AuthUser } from './interfaces/auth-user.interface';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

import {
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdatePasswordDto,
} from './dto/password.dto';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly dashboardGateway: DashboardGateway,
    private readonly auditLogs: AuditLogsService, // 2. Inject it here
  ) {}

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const user = await this.authService.register(dto);

    // 3. Log the registration using the newly created user as the actor
    void this.auditLogs
      .createLog(
        'REGISTER',
        'USER',
        {
          id: user.id,
          email: user.email,
          // FIX: Safely convert null to undefined so it matches the string | undefined type
          userName: user.userName ?? undefined,
        },
        user.id,
        `New user registered: ${user.email}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit Log failed',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    // Safely trigger real-time update
    this.triggerAdminUpdate();

    return user;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, user } = await this.authService.login(dto);

    res.cookie('access_token', token, {
      httpOnly: true,
      // Frontend and backend are deployed as separate Cloud Run services on
      // different *.run.app subdomains, which the Public Suffix List treats
      // as distinct sites. A `Lax` cookie is dropped by the browser on the
      // frontend's cross-site fetch(..., { credentials: 'include' }) calls,
      // so production needs `None` (which itself requires `secure: true`).
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      // Must match the JWT's expiresIn ('7d', see auth.module.ts) — a shorter
      // cookie silently logs users out while their token is still valid.
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    // Log the login using the authenticated user as the actor
    void this.auditLogs
      .createLog(
        'LOGIN',
        'USER',
        {
          id: user.id,
          email: user.email,
          userName: user.userName ?? undefined, // <-- FIX: Pass userName
        },
        user.id,
        `User logged in: ${user.email}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit Log failed',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.triggerAdminUpdate();

    return { user };
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  logout(
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthUser,
  ) {
    res.clearCookie('access_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      path: '/',
    });

    void this.auditLogs
      .createLog(
        'LOGOUT',
        'USER',
        {
          id: user.id,
          email: user.email,
          userName: user.userName ?? undefined, // <-- FIX: Pass userName from the CurrentUser
        },
        user.id,
        `User logged out: ${user.email}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit Log failed',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    return { message: 'Logged out successfully' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getProfile(@CurrentUser() user: AuthUser) {
    return user;
  }

  @Public()
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Patch('update-password')
  @UseGuards(JwtAuthGuard)
  updatePassword(
    @CurrentUser() user: AuthUser, // Cleaner than using @Request() and custom interface
    @Body() dto: UpdatePasswordDto,
  ) {
    return this.authService.updatePassword(user.id, dto);
  }

  /**
   * Helper to execute real-time updates safely.
   * This isolates websocket-related exceptions from failing HTTP requests.
   */
  private triggerAdminUpdate() {
    try {
      this.dashboardGateway.emitAdminUpdate();
    } catch (error) {
      this.logger.error(
        'Failed to emit real-time admin update',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
