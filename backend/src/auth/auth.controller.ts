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

import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import type { Response } from 'express';
import { JwtAuthGuard } from './jwt-auth.guard';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
import { Public } from './public.decorator';
import { CurrentUser } from './current-user.decorator';
import type { AuthUser } from './interfaces/auth-user.interface';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

import {
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdatePasswordDto,
} from './dto/password.dto';

// Shared options for the access_token cookie. SameSite is env-tunable:
// 'none' is required while the frontend is served from a different site
// than the API (the *.run.app setup), 'lax' once both live under one
// registrable domain (gesauenr.com / api.gesauenr.com) — set
// COOKIE_SAMESITE=lax there so the cookie regains CSRF protection.
// Browsers reject SameSite=None cookies without Secure, hence the ||.
function accessTokenCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  const sameSite =
    (['lax', 'strict', 'none'] as const).find(
      (v) => v === process.env.COOKIE_SAMESITE,
    ) ?? (isProd ? 'none' : 'lax');
  return {
    httpOnly: true,
    secure: isProd || sameSite === 'none',
    sameSite,
    path: '/',
  };
}

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly auditLogs: AuditLogsService, // 2. Inject it here
    private readonly permissionsService: PermissionsService,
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
      ...accessTokenCookieOptions(),
      // Must match the JWT's expiresIn ('7d', see auth.module.ts) — a shorter
      // cookie silently logs users out while their token is still valid.
      maxAge: 7 * 24 * 60 * 60 * 1000,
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

    return { user };
  }

  // "Sign in with Google": guard-free (the caller isn't logged in yet) but
  // throttled — each request costs a Google token verification, and the
  // endpoint mints sessions.
  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async googleLogin(
    @Body() dto: GoogleLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.googleLogin(dto.credential);

    // Verified Google identity with no account yet — the frontend sends
    // them to /register pre-filled; no cookie is set.
    if (result.status === 'signup_required') {
      return result;
    }

    const { token, user } = result;
    res.cookie('access_token', token, {
      ...accessTokenCookieOptions(),
      // Must match the JWT's expiresIn ('7d', see auth.module.ts).
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    void this.auditLogs
      .createLog(
        'LOGIN',
        'USER',
        {
          id: user.id,
          email: user.email,
          userName: user.userName ?? undefined,
        },
        user.id,
        `User logged in via Google: ${user.email}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit Log failed',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    return { status: 'ok', user };
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  logout(
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthUser,
  ) {
    res.clearCookie('access_token', accessTokenCookieOptions());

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

  // Returns the decoded token identity PLUS the caller's effective
  // permissions/current positions (resolved from the DB, not the JWT) so the
  // frontend can gate its UI. Backend guards remain the real enforcement.
  // Optional auth (not JwtAuthGuard): every anonymous visitor probes this on
  // page load, and a 401 here is just console noise — answer 200 with an
  // empty body instead so "not logged in" is a normal response, not an error.
  @Public()
  @Get('me')
  @UseGuards(OptionalJwtAuthGuard)
  async getProfile(@CurrentUser() user: AuthUser | null) {
    if (!user) return null;
    const access = await this.permissionsService.getEffectiveAccess(user);
    return {
      ...user,
      permissions: access.permissions,
      positions: access.positions,
    };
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
}
