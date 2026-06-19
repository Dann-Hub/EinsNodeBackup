import { UserRole } from '@prisma/client';

export interface AuthUser {
  userId: string;
  email: string;
  role: UserRole; // Upgrade: Locked down to exact Prisma database roles
}
