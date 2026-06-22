import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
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
      // --- 2. UPDATED: Tell Passport to look in the cookie jar ---
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: Request) => {
          // 1. Explicitly type the token variable
          let token: string | null = null;

          if (request && request.cookies) {
            // 2. Safely tell TypeScript that cookies is a dictionary of strings
            const cookies = request.cookies as Record<string, string>;

            // 3. Extract the token safely
            token = cookies['access_token'] || null;
          }

          return token;
        },
      ]),
      // -----------------------------------------------------------

      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  validate(payload: JwtPayload) {
    // Note: I kept your property names exactly the same so nothing else breaks!
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
    };
  }
}
