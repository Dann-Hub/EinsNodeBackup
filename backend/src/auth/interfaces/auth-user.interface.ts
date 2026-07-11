import { UserRole } from '@prisma/client';
import type { Permission } from '../permissions';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole; // Upgrade: Locked down to exact Prisma database roles
  userName?: string | null;
  // Attached by PermissionsGuard when a route carries @Can(...) metadata —
  // the resolved effective permissions and current position titles.
  permissions?: Permission[];
  positions?: string[];
}
