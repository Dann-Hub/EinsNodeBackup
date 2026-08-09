import { SetMetadata } from '@nestjs/common';

/**
 * Marks a route as intentionally public, bypassing the global JwtAuthGuard.
 * The guard reads this exact 'isPublic' metadata key (see jwt-auth.guard.ts).
 * Use only for routes that must be reachable without a session — anything
 * without @Public() now requires a valid access_token cookie by default.
 */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
