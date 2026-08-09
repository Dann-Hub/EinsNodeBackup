import { Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PERMISSIONS, isPermission, type Permission } from './permissions';
import type { AuthUser } from './interfaces/auth-user.interface';

export interface EffectiveAccess {
  permissions: Permission[];
  /** Titles of the current positions granting them (empty unless executive). */
  positions: string[];
}

interface CacheEntry {
  value: EffectiveAccess;
  expiresAt: number;
}

/**
 * Resolves a caller's effective permissions per request — never baked into
 * the JWT, so an executive whose term ends loses access on their next
 * request even mid-session.
 *
 * - ADMIN and PATRON hold the entire catalog implicitly (the admin-only
 *   surface is role-gated separately and never reachable via the catalog).
 * - MEMBER: union of Position.permissions across all *current* executive
 *   terms (isCurrent, startDate <= now, endDate null or in the future).
 *
 * Results are cached in-memory for a short TTL to keep hot paths off the
 * DB; writes that change assignments call invalidate(). The cache is
 * per-instance (Cloud Run), so cross-instance staleness is bounded by the
 * TTL — acceptable because it only ever delays a *revocation* by seconds.
 */
@Injectable()
export class PermissionsService {
  private static readonly CACHE_TTL_MS = 30_000;

  private readonly cache = new Map<string, CacheEntry>();

  constructor(private readonly prisma: PrismaService) {}

  async getEffectiveAccess(
    user: Pick<AuthUser, 'id' | 'role'>,
  ): Promise<EffectiveAccess> {
    if (user.role === UserRole.ADMIN || user.role === UserRole.PATRON) {
      return { permissions: [...PERMISSIONS], positions: [] };
    }

    const cached = this.cache.get(user.id);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const value = await this.resolveMemberAccess(user.id);
    this.cache.set(user.id, {
      value,
      expiresAt: Date.now() + PermissionsService.CACHE_TTL_MS,
    });

    return value;
  }

  /**
   * Drop cached resolutions after a write that changes who holds what
   * (executive appointments/removals, position permission edits). Position
   * edits affect an unknown set of users, so callers just clear everything —
   * the cache is tiny and repopulates on demand.
   */
  invalidate(userId?: string) {
    if (userId) {
      this.cache.delete(userId);
    } else {
      this.cache.clear();
    }
  }

  private async resolveMemberAccess(userId: string): Promise<EffectiveAccess> {
    const now = new Date();

    // User.memberId is the real FK for the User↔Member link (Member.userId is
    // a dead column) — traverse via the Member.user back-relation.
    const terms = await this.prisma.executive.findMany({
      where: {
        member: { user: { id: userId } },
        isCurrent: true,
        startDate: { lte: now },
        OR: [{ endDate: null }, { endDate: { gt: now } }],
      },
      select: {
        position: { select: { title: true, permissions: true } },
      },
    });

    const permissions = new Set<Permission>();
    const positions: string[] = [];

    for (const term of terms) {
      positions.push(term.position.title);
      for (const name of term.position.permissions) {
        // Filter through the catalog so stale/bad rows can't mint powers.
        if (isPermission(name)) {
          permissions.add(name);
        }
      }
    }

    return { permissions: [...permissions], positions };
  }
}
