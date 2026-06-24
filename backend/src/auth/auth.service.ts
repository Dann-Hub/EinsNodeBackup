import {
  BadRequestException,
  NotFoundException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
// import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import * as crypto from 'crypto';
import { Gender, Prisma } from '@prisma/client';
import { InternalServerErrorException } from '@nestjs/common';
import { ConflictException } from '@nestjs/common';

import {
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdatePasswordDto,
} from './dto/password.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}
  private mapGender(genderStr: string): Gender {
    const normalized = genderStr.toUpperCase();
    if (normalized === 'MALE' || normalized === 'FEMALE') {
      return normalized;
    }
    throw new BadRequestException('Invalid gender provided');
  }

  async register(dto: RegisterDto) {
    try {
      const identifier = dto.identifier.toUpperCase().trim();
      const isReference = identifier.startsWith('UA');

      // 1. Check for existing User by email
      // We include the 'member' relation to verify if this user is linked to the current ID
      const existingUser = await this.prisma.user.findUnique({
        where: { email: dto.email },
        include: { member: true },
      });

      if (existingUser && existingUser.member) {
        // Extract the identifier from the linked member
        const linkedId =
          existingUser.member.indexNumber ||
          existingUser.member.referenceNumber;

        // If the email belongs to a user linked to a DIFFERENT identifier, block it
        if (linkedId !== identifier) {
          throw new ConflictException(
            'This email is already registered to a different account.',
          );
        }
      }

      // 2. Prepare member data
      const memberData: Prisma.MemberCreateInput = {
        ...dto.memberDetails,
        gender:
          dto.memberDetails.gender === 'MALE' ||
          dto.memberDetails.gender === 'FEMALE'
            ? dto.memberDetails.gender
            : undefined,
        dateOfBirth: dto.memberDetails.dateOfBirth
          ? new Date(dto.memberDetails.dateOfBirth)
          : undefined,
        email: dto.email,
        phone: dto.phone,
        ...(isReference
          ? { referenceNumber: identifier }
          : { indexNumber: identifier }),
      };

      // 3. Upsert Member
      const member = await this.prisma.member.upsert({
        where: isReference
          ? { referenceNumber: identifier }
          : { indexNumber: identifier },
        update: memberData,
        create: memberData,
      });

      // 4. Secure Link (User upsert)
      const hashedPassword = await bcrypt.hash(dto.password, 10);
      const user = await this.prisma.user.upsert({
        where: { email: dto.email },
        update: {
          password: hashedPassword,
          memberId: member.id,
        },
        create: {
          email: dto.email,
          password: hashedPassword,
          memberId: member.id,
        },
      });

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { password, ...result } = user;
      return result;
    } catch (error) {
      if (error instanceof ConflictException) throw error; // Pass through our custom exception
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';
      throw new InternalServerErrorException(`${errorMessage}`);
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: {
        email: dto.email,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const validPassword = await bcrypt.compare(dto.password, user.password);

    if (!validPassword) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    return {
      access_token: await this.jwtService.signAsync(payload),
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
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
      // Always return a generic success message to prevent "Email Enumeration" attacks
      return { message: 'If an account exists, a reset link has been sent.' };
    }

    // Generate a secure random token that expires in 1 hour
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 3600000); // 1 hour from now

    await this.prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExpiry },
    });

    // TODO: In production, send this token via Email (Nodemailer/SendGrid)
    // For now, we log it so you can test the frontend!
    console.log(
      `\n=== PASSWORD RESET TOKEN FOR ${user.email} ===\n${resetToken}\n==========================================\n`,
    );

    return { message: 'If an account exists, a reset link has been sent.' };
  }

  // 2. RESET PASSWORD (Uses Token)
  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        resetToken: dto.token,
        resetTokenExpiry: { gt: new Date() }, // Ensures token hasn't expired
      },
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired reset token.');
    }

    // Hash the new password and clear the tokens
    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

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
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { message: 'Password updated successfully.' };
  }
}
