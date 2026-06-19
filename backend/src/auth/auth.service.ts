import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    // 1. Check if user exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new BadRequestException('Email already exists');
    }

    // 2. Hash the password (This fixes your TS2304 error)
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // 3. Create the user
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        password: hashedPassword, // Now 'hashedPassword' is defined and accessible
        role: UserRole.MEMBER,
        memberId: dto.memberId,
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
      // Upgrade: Send the user object back so the frontend doesn't need a second HTTP call
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        memberId: user.memberId,
      },
    };
  }
}
