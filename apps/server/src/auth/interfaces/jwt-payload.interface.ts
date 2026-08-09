import { UserRole } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  email: string;
  userName?: string;
  role: UserRole;
}
