import {
  BadRequestException,
  NotFoundException,
  Injectable,
  Logger,
  UnauthorizedException,
  InternalServerErrorException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client } from 'google-auth-library';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import * as crypto from 'crypto';
import { Gender, Prisma, UserRole } from '@prisma/client';
import { determineMemberCategory } from '../common/member-category';

import {
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdatePasswordDto,
} from './dto/password.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  // The verify audience is passed per-call, so a bare client suffices;
  // a field (not a local) so tests can substitute a stub.
  private googleClient = new OAuth2Client();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mail: MailService,
  ) {}

  private mapGender(genderStr: string): Gender {
    const normalized = genderStr.toUpperCase();
    if (normalized === 'MALE' || normalized === 'FEMALE') {
      return normalized;
    }
    throw new BadRequestException('Invalid gender provided');
  }

  async register(dto: RegisterDto) {
    const identifier = dto.identifier.toUpperCase().trim();
    const isReference = identifier.startsWith('UA');

    // 1. Construct the userName from MemberDetails
    // We use .filter(Boolean) to ignore undefined/null and join with a space
    const fullName = [
      dto.memberDetails.firstName,
      dto.memberDetails.otherNames,
      dto.memberDetails.lastName,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    // (Existing check for existingUser remains the same...)
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { member: true },
    });

    // SECURITY: registration must never write to an existing User row. Any
    // email that already has an account is rejected outright — including
    // accounts with no linked Member (staff accounts created via POST /users
    // never set memberId), which would otherwise fall through to the user
    // write below and have their password hash overwritten by an anonymous
    // caller. Owners of an existing account log in or use "Forgot Password".
    if (existingUser) {
      const linkedId = existingUser.member
        ? existingUser.member.indexNumber || existingUser.member.referenceNumber
        : null;
      throw new ConflictException(
        linkedId === identifier
          ? 'This identifier is already registered. Please log in, or use "Forgot Password" if you no longer have access.'
          : 'This email is already registered to a different account.',
      );
    }

    // SECURITY: Registration upserts the Member row by identifier alone, which
    // would otherwise let anyone who knows/guesses a valid index or reference
    // number claim an existing student's record and overwrite their contact
    // details. Before touching an existing Member, make sure the caller either
    // (a) hasn't already been claimed by someone else, or (b) actually knows
    // a contact detail the school already has on file for that identifier.
    const existingMember = await this.prisma.member.findUnique({
      where: isReference
        ? { referenceNumber: identifier }
        : { indexNumber: identifier },
    });

    if (existingMember) {
      // NOTE: the FK for this relation lives on User.memberId (see schema.prisma) —
      // Member.userId is a separate, never-written column, so it can't be used here.
      const claimedBy = await this.prisma.user.findFirst({
        where: { memberId: existingMember.id },
        select: { id: true },
      });

      if (claimedBy) {
        throw new ConflictException(
          'This identifier is already registered. Please log in, or use "Forgot Password" if you no longer have access.',
        );
      }

      const normalizePhone = (value?: string | null) =>
        value ? value.replace(/\D/g, '') : '';

      const knownEmail = existingMember.email?.trim().toLowerCase();
      const knownPhone = normalizePhone(existingMember.phone);
      const suppliedEmail = dto.email.trim().toLowerCase();
      const suppliedPhone = normalizePhone(dto.phone);

      const hasKnownContact = !!knownEmail || !!knownPhone;
      const matchesKnownContact =
        (!!knownEmail && knownEmail === suppliedEmail) ||
        (!!knownPhone && knownPhone === suppliedPhone);

      if (hasKnownContact && !matchesKnownContact) {
        throw new ConflictException(
          'The email or phone number provided does not match our records for this identifier. Please contact an administrator for assistance.',
        );
      }
    }

    // 2. Prepare member data...
    // Classify from the supplied level, falling back to the level already on
    // file for a pre-imported member; leave the category alone (create-time
    // default FRESHER) when no level is known at all.
    const effectiveLevel = dto.memberDetails.level ?? existingMember?.level;
    const memberData: Prisma.MemberCreateInput = {
      ...dto.memberDetails,
      gender: dto.memberDetails.gender
        ? this.mapGender(dto.memberDetails.gender)
        : undefined,
      dateOfBirth: dto.memberDetails.dateOfBirth
        ? new Date(dto.memberDetails.dateOfBirth)
        : undefined,
      email: dto.email,
      phone: dto.phone,
      memberCategory: effectiveLevel
        ? determineMemberCategory(effectiveLevel)
        : undefined,
      ...(isReference
        ? { referenceNumber: identifier }
        : { indexNumber: identifier }),
    };

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const member = await tx.member.upsert({
          where: isReference
            ? { referenceNumber: identifier }
            : { indexNumber: identifier },
          update: memberData,
          create: memberData,
        });

        // 3. Include userName in the User create.
        // Create only — never upsert. The email uniqueness check above is a
        // read that could race another registration, so the write itself must
        // be the one that can only ever add a row; a duplicate email surfaces
        // as P2002 and is translated to a 409 below.
        const user = await tx.user.create({
          data: {
            email: dto.email,
            password: hashedPassword,
            memberId: member.id,
            userName: fullName, // <-- ADDED: Sync the userName
          },
        });

        return user;
      });

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { password, ...userWithoutPassword } = result;
      this.logger.log(`User registered: ${userWithoutPassword.email}`);
      return userWithoutPassword;
    } catch (error) {
      // Handle known exceptions to avoid re-wrapping them
      if (
        error instanceof ConflictException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }

      // Handle Prisma unique constraint violations gracefully without leaking info
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException(
            'The identifier or email address is already associated with another account.',
          );
        }
      }

      // Log the actual error for developer debugging
      this.logger.error(
        `Registration failed for email ${dto.email}: ${(error as Error).message}`,
        (error as Error).stack,
      );
      throw new InternalServerErrorException(
        'An unexpected error occurred during registration.',
      );
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user || !(await bcrypt.compare(dto.password, user.password))) {
      this.logger.warn(`Failed login attempt for email: ${dto.email}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    this.logger.log(`User logged in: ${user.email}`);

    // 1. Add userName to the JWT payload so it travels with every request
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      userName: user.userName, // <-- ADDED
    };
    const token = await this.jwtService.signAsync(payload);

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        userName: user.userName, // <-- Ensure this is returned!
        memberId: user.memberId,
      },
    };
  }

  /**
   * "Sign in with Google" (GIS ID-token flow). Verifies the ID token, then:
   * - user found by googleId (or by verified email, linking googleId on
   *   first use) → same JWT/cookie session as password login;
   * - no account → `signup_required` with the verified profile, so the
   *   frontend can pre-fill /register. No auto-provisioning: registration
   *   stays identifier-based with its anti-takeover checks.
   */
  async googleLogin(credential: string) {
    // Sign-in shares the Drive OAuth client (GOOGLE_CLIENT_ID) by default;
    // GOOGLE_SIGNIN_CLIENT_ID overrides it if a dedicated sign-in client is
    // ever created. The value is the ID token's expected audience.
    const clientId =
      process.env.GOOGLE_SIGNIN_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      throw new ServiceUnavailableException(
        'Google sign-in is not configured (GOOGLE_SIGNIN_CLIENT_ID / GOOGLE_CLIENT_ID).',
      );
    }

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      this.logger.warn('Google sign-in: ID token failed verification');
      throw new UnauthorizedException('Invalid Google credential.');
    }

    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      this.logger.warn('Google sign-in: token missing sub/verified email');
      throw new UnauthorizedException(
        'Your Google account email is not verified.',
      );
    }

    const email = payload.email.toLowerCase().trim();

    let user = await this.prisma.user.findUnique({
      where: { googleId: payload.sub },
    });

    if (!user) {
      // First Google sign-in for this identity: match by verified email and
      // remember the stable `sub` so a later Google email change can't break
      // (or hijack) the link.
      const byEmail = await this.prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
      });

      if (byEmail) {
        if (byEmail.googleId && byEmail.googleId !== payload.sub) {
          this.logger.warn(
            `Google sign-in: ${email} matches a user already linked to a different Google account`,
          );
          throw new UnauthorizedException(
            'This account is linked to a different Google account.',
          );
        }
        // Staff accounts (PATRON/ADMIN/SUPER_ADMIN) are created by an admin
        // typing an email — a typo there must not hand a staff session to
        // whoever owns the mistyped address. Only auto-link staff once
        // they've proven mailbox ownership (consumed their emailed
        // invite/reset token). Members typed their own email at
        // registration, so Google's email_verified is proof enough.
        if (byEmail.role !== UserRole.MEMBER && !byEmail.emailVerifiedAt) {
          this.logger.warn(
            `Google sign-in blocked for unverified staff account: ${email}`,
          );
          throw new UnauthorizedException(
            'Please set your password using your invite email before signing in with Google.',
          );
        }
        user = await this.prisma.user.update({
          where: { id: byEmail.id },
          // Google attests the email is verified, so record that too.
          data: {
            googleId: payload.sub,
            emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(),
          },
        });
        this.logger.log(`Google account linked for user: ${user.email}`);
      }
    }

    if (!user) {
      return {
        status: 'signup_required' as const,
        profile: {
          email,
          firstName: payload.given_name ?? '',
          lastName: payload.family_name ?? '',
        },
      };
    }

    this.logger.log(`User logged in via Google: ${user.email}`);

    const jwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      userName: user.userName,
    };
    const token = await this.jwtService.signAsync(jwtPayload);

    return {
      status: 'ok' as const,
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        userName: user.userName,
        memberId: user.memberId,
      },
    };
  }

  // 1. FORGOT PASSWORD (Generates Token)
  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) {
      this.logger.warn(
        `Forgot-password request for unknown email: ${dto.email}`,
      );
      // Return a generic success message to prevent user enumeration attacks
      return { message: 'If an account exists, a reset link has been sent.' };
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 3600000); // 1 hour validity

    await this.prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExpiry },
    });

    this.logger.log(`Password reset token generated for user: ${user.email}`);

    const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:3000';
    const resetUrl = `${frontendUrl}/reset-password?token=${resetToken}`;
    const sent = await this.mail.send(
      user.email,
      'Reset your GESA-UENR password',
      `<p>Hello${user.userName ? ` ${user.userName}` : ''},</p>
       <p>We received a request to reset your GESA-UENR password. The link below is valid for 1 hour:</p>
       <p><a href="${resetUrl}">Reset your password</a></p>
       <p>If you didn't request this, you can safely ignore this email.</p>`,
    );
    if (!sent && process.env.NODE_ENV !== 'production') {
      // Dev convenience only — never log live reset links in production.
      this.logger.log(`Password reset link (mail not configured): ${resetUrl}`);
    }

    return { message: 'If an account exists, a reset link has been sent.' };
  }

  // 2. RESET PASSWORD (Uses Token)
  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        resetToken: dto.token,
        resetTokenExpiry: { gt: new Date() },
      },
    });

    if (!user) {
      this.logger.warn('Reset-password attempt with invalid or expired token');
      throw new BadRequestException('Invalid or expired reset token.');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiry: null,
        // Consuming a token that was emailed to this address proves the
        // user controls the mailbox — this is what activates staff invites
        // (and unlocks Google sign-in auto-linking for staff).
        emailVerifiedAt: new Date(),
      },
    });

    this.logger.log(`Password reset completed for user: ${user.email}`);

    return { message: 'Password has been successfully reset.' };
  }

  // 3. UPDATE PASSWORD (Logged In Users)
  async updatePassword(userId: string, dto: UpdatePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const isPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.password,
    );
    if (!isPasswordValid) {
      this.logger.warn(
        `Failed password-update attempt for user ${userId}: current password mismatch`,
      );
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    this.logger.log(`Password updated for user: ${user.email}`);

    return { message: 'Password updated successfully.' };
  }
}
