import { SetMetadata } from '@nestjs/common';
import type { Permission } from './permissions';

export const CAN_KEY = 'requiredPermissions';

/**
 * Gate a route on the permission catalog. Listing several permissions means
 * ANY of them grants access (e.g. @Can('announcements.create',
 * 'announcements.publish') for the drafts listing). ADMIN always passes;
 * PATRON holds the whole catalog implicitly; MEMBER callers are resolved
 * against their current executive terms per request.
 */
export const Can = (...permissions: Permission[]) =>
  SetMetadata(CAN_KEY, permissions);
