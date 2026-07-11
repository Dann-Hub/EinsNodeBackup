/**
 * Code-defined permission catalog. Assignment is data-driven: each Position
 * row holds a subset of these names (Position.permissions), and a member's
 * effective permissions are the union across their current executive terms.
 *
 * Deliberately NOT in this catalog (admin-only forever, never grantable to a
 * position): user management, system settings, payment accounts (Paystack
 * subaccounts), academic-year creation/activation, and editing what a
 * position is allowed to do. Those routes stay behind @Roles(ADMIN).
 */
export const PERMISSIONS = [
  'members.view',
  'members.manage',
  'payments.record',
  'payments.view',
  'payments.export',
  'bills.manage',
  'announcements.create',
  'announcements.publish',
  'events.manage',
  'reports.view',
  'audit.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
