import { UserRole } from '@prisma/client';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole; // Upgrade: Locked down to exact Prisma database roles
  userName?: string | null;
}
