import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import type { JwtPayload } from './interfaces/jwt-payload.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    const jwtSecret = configService.get<string>('JWT_SECRET');

    if (!jwtSecret) {
      throw new Error('JWT_SECRET is not defined in environment variables');
    }

    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: Request) => {
          let token: string | null = null;

          if (request && request.cookies) {
            const cookies = request.cookies as Record<string, string>;
            token = cookies['access_token'] || null;
          }

          return token;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  validate(payload: JwtPayload) {
    return {
      id: payload.sub,
      email: payload.email,
      // SUPER_ADMIN was collapsed into ADMIN, but cookies live 7 days —
      // tokens minted before the migration still carry the retired value.
      // Map it here so those sessions keep working until they expire.
      role:
        (payload.role as string) === 'SUPER_ADMIN'
          ? UserRole.ADMIN
          : payload.role,
      // 1. Safe-cast the payload to access the dynamic userName field
      userName: payload.userName || null,
    };
  }
}
