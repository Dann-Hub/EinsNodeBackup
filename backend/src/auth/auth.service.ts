import {
  BadRequestException,
  NotFoundException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import * as crypto from 'crypto';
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

  async register(dto: RegisterDto) {
    // 1. Hunt down the Member using their Index or Reference Number
    const member = await this.prisma.member.findFirst({
      where: {
        OR: [
          { indexNumber: dto.identifier },
          { referenceNumber: dto.identifier },
        ],
      },
    });

    // If they aren't in the system, block the registration
    if (!member) {
      throw new NotFoundException(
        `Registration failed. No student record found matching identifier: ${dto.identifier}. Please contact the SRC office.`,
      );
    }

    // 2. Ensure no one has used this email OR claimed this student profile yet
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: dto.email },
          { memberId: member.id }, // Prevents one student from having two login accounts
        ],
      },
    });

    if (existingUser) {
      throw new BadRequestException(
        'An account with this email or index/reference number already exists.',
      );
    }

    // 3. Hash the password securely
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // 4. Create the User and glue it to the Member profile automatically
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        password: hashedPassword,
        role: UserRole.MEMBER,
        memberId: member.id, // <-- THE CRITICAL LINK
      },
      select: {
        id: true,
        email: true,
        role: true,
        memberId: true,
        createdAt: true,
      },
    });

    return {
      message: 'User created successfully',
      user,
    };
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
