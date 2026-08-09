/**
 * Session gate for the editor AI routes (/api/ai/command, /copilot, /title).
 *
 * These are Next route handlers, so none of the backend's Nest guards apply to
 * them — until this existed they were reachable anonymously by anyone on the
 * internet, spending Vertex tokens on the association's bill (and /copilot
 * fires on a 500ms debounce while typing, so it's the volume one).
 *
 * The backend stays the single authority on identity: the caller's httpOnly
 * `access_token` cookie is forwarded to GET /auth/me, and access requires the
 * same `blog.manage` permission the blog write routes do (@Can('blog.manage')
 * in blog.controller.ts). No JWT secret is copied into the frontend service and
 * no permission logic is reimplemented here.
 */

import { createHash } from 'node:crypto';

import { NextResponse } from 'next/server';

/**
 * Where *this server* reaches the backend. NEXT_PUBLIC_BACKEND_API_URL is
 * whatever the browser uses, which under next.config's same-origin proxy is
 * the relative `/api` — server-side fetch can't take a relative URL, so fall
 * back to the internal target that the rewrite itself forwards to.
 */
function backendBase(): string | null {
    // Same precedence and default as next.config's rewrite and public-api.ts:
    // these three have to agree, or the session check would target a
    // different backend than the proxy the request came through.
    if (process.env.BACKEND_INTERNAL_API_URL) {
        return process.env.BACKEND_INTERNAL_API_URL;
    }
    const publicUrl = process.env.NEXT_PUBLIC_BACKEND_API_URL;
    if (publicUrl && /^https?:\/\//i.test(publicUrl)) return publicUrl;
    // publicUrl is relative ('/api', the same-origin proxy) and no internal
    // target was given — the rewrite is defaulting to local dev, so match it.
    return process.env.NODE_ENV === 'production'
        ? null
        : 'http://localhost:3001/api';
}

/** Matches the permission gating the blog controller's write routes. */
const REQUIRED_PERMISSION = 'blog.manage';

/**
 * Mirrors PermissionsService's own 30s cache, so a revoked permission stops
 * working here no later than it does on the backend. Only *successful*
 * lookups are cached — a rejection is never allowed to outlive the request
 * that produced it, so a fresh login takes effect immediately.
 */
const SESSION_TTL_MS = 30_000;

const RATE_WINDOW_MS = 60_000;

interface CachedSession {
    userId: string;
    expiresAt: number;
}

interface RateWindow {
    count: number;
    resetAt: number;
}

const sessions = new Map<string, CachedSession>();
const rateWindows = new Map<string, RateWindow>();

/** Keeps the maps from growing without bound on a long-lived instance. */
function sweep<T extends { expiresAt: number } | { resetAt: number }>(
    map: Map<string, T>,
    now: number,
) {
    if (map.size < 512) return;
    for (const [key, entry] of map) {
        const until = 'expiresAt' in entry ? entry.expiresAt : entry.resetAt;
        if (until <= now) map.delete(key);
    }
}

function readAccessToken(req: Request): string | null {
    const header = req.headers.get('cookie');
    if (!header) return null;
    for (const part of header.split(';')) {
        const [name, ...rest] = part.trim().split('=');
        if (name === 'access_token') return rest.join('=') || null;
    }
    return null;
}

/**
 * Resolves the caller against the backend. Returns their user id when the
 * session is valid *and* carries the editor permission, else null.
 */
async function resolveSession(
    token: string,
    backendUrl: string,
): Promise<string | null> {
    const now = Date.now();
    const key = createHash('sha256').update(token).digest('hex');

    const cached = sessions.get(key);
    if (cached && cached.expiresAt > now) return cached.userId;

    const res = await fetch(`${backendUrl}/auth/me`, {
        headers: { cookie: `access_token=${token}` },
        cache: 'no-store',
    });
    if (!res.ok) return null;

    // /auth/me is behind OptionalJwtAuthGuard, so an unrecognised token isn't
    // a 401 — the handler returns null, which Nest sends as an *empty* 200
    // body. res.json() would throw on that and read as a server fault rather
    // than the rejection it actually is.
    const raw = (await res.text()).trim();
    if (!raw || raw === 'null') return null;

    let user: { id?: string; permissions?: string[] } | null;
    try {
        user = JSON.parse(raw) as { id?: string; permissions?: string[] };
    } catch {
        console.error('[ai/auth] /auth/me returned a non-JSON body');
        return null;
    }
    if (!user?.id) return null;
    if (!user.permissions?.includes(REQUIRED_PERMISSION)) return null;

    sweep(sessions, now);
    sessions.set(key, { userId: user.id, expiresAt: now + SESSION_TTL_MS });

    return user.id;
}

/**
 * Per-user request cap. In-memory and per-instance (Cloud Run runs several),
 * so this is a runaway-client guard rather than a precise quota — the real
 * protection against anonymous abuse is the session check above.
 */
function withinRateLimit(userId: string, route: string, limit: number): boolean {
    const now = Date.now();
    const key = `${route}:${userId}`;
    const window = rateWindows.get(key);

    if (!window || window.resetAt <= now) {
        sweep(rateWindows, now);
        rateWindows.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
        return true;
    }

    window.count += 1;
    return window.count <= limit;
}

export type AIGateResult =
    | {
          ok: true;
          userId: string;
          /** Forwarded by app-data tools so the backend authorizes as the caller. */
          token: string;
          /** Absolute base URL this server should use to reach the backend. */
          backendUrl: string;
      }
    | { ok: false; response: NextResponse };

/**
 * Call first in every AI route handler; return `response` when `ok` is false.
 *
 * @param limit requests per minute per user for this route
 */
export async function guardAIRoute(
    req: Request,
    route: string,
    limit: number,
): Promise<AIGateResult> {
    const backendUrl = backendBase();
    if (!backendUrl) {
        // Fail closed: without a backend to ask, we can't establish identity.
        console.error(
            '[ai/auth] no absolute backend URL (set NEXT_PUBLIC_BACKEND_API_URL or BACKEND_INTERNAL_API_URL)',
        );
        return {
            ok: false,
            response: NextResponse.json(
                { error: 'AI is unavailable: the server is misconfigured.' },
                { status: 503 },
            ),
        };
    }

    const token = readAccessToken(req);
    if (!token) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: 'Sign in to use the editor AI.' },
                { status: 401 },
            ),
        };
    }

    let userId: string | null;
    try {
        userId = await resolveSession(token, backendUrl);
    } catch (error) {
        console.error('[ai/auth] session lookup failed:', error);
        return {
            ok: false,
            response: NextResponse.json(
                { error: 'Could not verify your session. Try again.' },
                { status: 503 },
            ),
        };
    }

    if (!userId) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: 'Your account cannot use the editor AI.' },
                { status: 403 },
            ),
        };
    }

    if (!withinRateLimit(userId, route, limit)) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: 'Too many AI requests — give it a moment.' },
                { status: 429 },
            ),
        };
    }

    return { ok: true, userId, token, backendUrl };
}
