/**
 * Code-defined permission catalog. Assignment is data-driven: each Position
 * row holds a subset of these names (Position.permissions), and a member's
 * effective permissions are the union across their current executive terms.
 *
 * Deliberately NOT in this catalog (admin-only forever, never grantable to a
 * position): user management, system settings, payment-account writes
 * (creating/updating Paystack subaccounts — reading them is grantable via
 * payment-accounts.view below), academic-year creation/activation, and
 * editing what a position is allowed to do. Those routes stay behind
 * @Roles(ADMIN).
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
  // Public-site content: opportunities board, photo gallery, the
  // patron/personality spotlight blocks on the homepage, and rich-text
  // bulletins/blog posts authored in the rich-text editor.
  'opportunities.manage',
  'gallery.manage',
  'spotlights.manage',
  'blog.manage',
  'reports.view',
  'audit.view',
  // Appoint/remove executives — grantable to a position (e.g. the President).
  // Editing what a position is allowed to do stays admin-only, and non-staff
  // holders can never touch a term of a position that itself grants this, so
  // an appointing executive cannot mint or remove other appointers.
  'executives.appoint',
  // Read-only view of payment accounts (Paystack subaccounts) — grantable to
  // a position (e.g. the President). Creating/updating them, and the Paystack
  // bank-list/resolve helpers that only serve the create form, stay
  // admin-only: subaccounts move real money.
  'payment-accounts.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
