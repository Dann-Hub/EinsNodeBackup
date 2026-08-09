// Frontend mirror of the backend permission catalog
// (backend/src/auth/permissions.ts). This gating is cosmetic — the backend
// guards re-check every API call; hiding a menu item is UX, not security.

export type Permission =
    | 'members.view'
    | 'members.manage'
    | 'payments.record'
    | 'payments.view'
    | 'payments.export'
    | 'bills.manage'
    | 'announcements.create'
    | 'announcements.publish'
    | 'events.manage'
    | 'opportunities.manage'
    | 'gallery.manage'
    | 'spotlights.manage'
    | 'blog.manage'
    | 'reports.view'
    | 'audit.view'
    | 'executives.appoint'
    | 'payment-accounts.view';

export interface PermissionedUser {
    role?: string;
    permissions?: string[];
    positions?: string[];
}

export const isAdmin = (user?: PermissionedUser | null) =>
    user?.role?.toUpperCase() === 'ADMIN' ||
    // Retired role, still possible in a pre-migration JWT during the 7-day
    // cookie window — the backend already treats it as ADMIN.
    user?.role?.toUpperCase() === 'SUPER_ADMIN';

export const isPatron = (user?: PermissionedUser | null) =>
    user?.role?.toUpperCase() === 'PATRON';

// GET /auth/me returns effective permissions with admin/patron already
// holding the full catalog, so membership checks don't special-case roles.
export const hasPermission = (
    user: PermissionedUser | null | undefined,
    ...anyOf: Permission[]
) => anyOf.some((p) => user?.permissions?.includes(p));

// A current executive: plain MEMBER role whose positions grant something.
export const isExecutive = (user?: PermissionedUser | null) =>
    !isAdmin(user) && !isPatron(user) && (user?.permissions?.length ?? 0) > 0;

// Executives and staff share the navy admin shell; plain members keep the
// member portal shell.
export const usesAdminShell = (user?: PermissionedUser | null) =>
    isAdmin(user) || isPatron(user) || isExecutive(user);

// Personal member pages — exact paths. Executives keep these alongside
// their admin-shell pages; admins/patrons have no member record, so they
// get redirected away exactly as before.
export const MEMBER_ONLY_PATHS = [
    '/dashboard/profile',
    '/dashboard/payments',
    '/dashboard/history',
    '/dashboard/settings',
];

interface RouteRule {
    prefix: string;
    allowed: (user: PermissionedUser) => boolean;
}

// Admin-shell sections (prefix match; trailing slash where needed to keep
// them distinct from the member's routes, e.g. /dashboard/payment/ vs the
// member's /dashboard/payments)
const ROUTE_RULES: RouteRule[] = [
    { prefix: '/dashboard/members', allowed: (u) => hasPermission(u, 'members.view', 'members.manage') },
    { prefix: '/dashboard/payment/summary', allowed: (u) => hasPermission(u, 'payments.view') },
    { prefix: '/dashboard/payment/list', allowed: (u) => hasPermission(u, 'payments.view', 'payments.record') },
    { prefix: '/dashboard/payment/bill-management', allowed: (u) => hasPermission(u, 'bills.manage') },
    // Viewing is grantable (e.g. President); creating/updating stays admin-only
    { prefix: '/dashboard/payment/payment-accounts', allowed: (u) => hasPermission(u, 'payment-accounts.view') },
    { prefix: '/dashboard/payment/', allowed: (u) => hasPermission(u, 'payments.view', 'payments.record', 'bills.manage') },
    { prefix: '/dashboard/paystack-transactions', allowed: (u) => hasPermission(u, 'payments.view') },
    { prefix: '/dashboard/announcement', allowed: (u) => hasPermission(u, 'announcements.create', 'announcements.publish') },
    { prefix: '/dashboard/events', allowed: (u) => hasPermission(u, 'events.manage') },
    // Public-site content (opportunities/spotlights/gallery; the hero-images
    // panel inside is additionally admin-only, enforced by the backend)
    { prefix: '/dashboard/content', allowed: (u) => hasPermission(u, 'opportunities.manage', 'gallery.manage', 'spotlights.manage') },
    // Rich-text bulletins/blog posts (rich-text editor)
    { prefix: '/dashboard/blog', allowed: (u) => hasPermission(u, 'blog.manage') },
    { prefix: '/dashboard/report', allowed: (u) => hasPermission(u, 'reports.view') },
    { prefix: '/dashboard/audit', allowed: (u) => hasPermission(u, 'audit.view') },
    // Staff (patron/admin) plus positions granted executives.appoint (e.g. President)
    { prefix: '/dashboard/executives', allowed: (u) => hasPermission(u, 'executives.appoint') },
    // Admin-only forever — editing what a position IS (and the rights it
    // carries) is @Roles(ADMIN) on the backend, so executives.appoint holders
    // could open this page but get a 403 on every write.
    { prefix: '/dashboard/positions', allowed: isAdmin },
    { prefix: '/dashboard/users', allowed: isAdmin },
    { prefix: '/dashboard/settings/', allowed: isAdmin },
];

/**
 * Route-level answer for the dashboard layout: may this user visit this
 * pathname? (Personal member pages are handled separately by the layout.)
 */
export function canAccessPath(user: PermissionedUser, pathname: string): boolean {
    const rule = ROUTE_RULES.find((r) => pathname.startsWith(r.prefix));
    return rule ? rule.allowed(user) : true;
}
