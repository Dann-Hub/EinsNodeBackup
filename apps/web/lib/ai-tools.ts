/**
 * App-data tools for the editor AI's deep tier.
 *
 * These let a grounded action write around the association's real data —
 * "draft this week's bulletin" pulling the actual upcoming events rather than
 * inventing them. Every tool is a read against the Nest backend, called with
 * the editor user's own cookie so the backend's guards still decide what is
 * visible; nothing here re-implements authorization.
 *
 * Two deliberate constraints:
 * - Only endpoints that are already @Public are wired up, so a tool result can
 *   never expose more than the public site does.
 * - Results are projected down to the few fields a writer needs. The raw
 *   /executives payload, for instance, carries member email, phone, DOB and
 *   address; none of that belongs in a model prompt, so only the name,
 *   programme and position survive.
 */

import { tool } from 'ai';
import { z } from 'zod';

export interface AppDataContext {
    backendUrl: string;
    /** The caller's access_token, forwarded so the backend authorizes as them. */
    token: string;
}

/** Model context is precious — long prose gets clipped, not passed whole. */
function clip(text: unknown, max: number): string {
    if (typeof text !== 'string') return '';
    const flat = text.replace(/\s+/g, ' ').trim();
    return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

function day(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

async function readJson<T>(
    ctx: AppDataContext,
    path: string,
): Promise<T | null> {
    const res = await fetch(`${ctx.backendUrl}${path}`, {
        headers: { cookie: `access_token=${ctx.token}` },
        cache: 'no-store',
    });
    if (!res.ok) return null;
    const body = (await res.text()).trim();
    if (!body) return null;
    try {
        return JSON.parse(body) as T;
    } catch {
        return null;
    }
}

type Row = Record<string, unknown>;

/** Tools are keyed by the name the model calls them by. */
export function appDataTools(ctx: AppDataContext) {
    const failed = (what: string) => ({
        error: `Could not load ${what} right now.`,
    });

    return {
        upcoming_events: tool({
            description:
                "The association's scheduled upcoming events, soonest first. Use for bulletins, previews, and 'what's coming up' sections.",
            inputSchema: z.object({
                limit: z.number().int().min(1).max(20).default(5),
            }),
            execute: async ({ limit }) => {
                const rows = await readJson<Row[]>(ctx, '/events/upcoming');
                if (!rows) return failed('upcoming events');
                return rows.slice(0, limit).map((e) => ({
                    title: clip(e.title, 120),
                    category: e.category ?? null,
                    venue: clip(e.venue, 80) || null,
                    startDate: day(e.startDate),
                    endDate: day(e.endDate),
                    summary: clip(e.excerpt || e.description, 240),
                }));
            },
        }),

        recent_announcements: tool({
            description:
                'Recently published announcements, newest first. Use to reference or recap what members have already been told.',
            inputSchema: z.object({
                limit: z.number().int().min(1).max(20).default(5),
            }),
            execute: async ({ limit }) => {
                const rows = await readJson<Row[]>(
                    ctx,
                    '/announcements/published',
                );
                if (!rows) return failed('announcements');
                return rows.slice(0, limit).map((a) => ({
                    title: clip(a.title, 120),
                    published: day(a.createdAt),
                    summary: clip(a.content, 240),
                }));
            },
        }),

        current_executives: tool({
            description:
                'The current executive committee: who holds which position. Use when naming officers or attributing a message.',
            inputSchema: z.object({}),
            execute: async () => {
                const rows = await readJson<Row[]>(ctx, '/executives');
                if (!rows) return failed('the executive roster');
                return rows
                    .filter((x) => x.isCurrent)
                    .map((x) => {
                        const member = (x.member ?? {}) as Row;
                        const position = (x.position ?? {}) as Row;
                        const name = [member.firstName, member.lastName]
                            .filter(Boolean)
                            .join(' ');
                        return {
                            name: clip(name, 80),
                            position: clip(position.title, 80),
                            programme: clip(member.programme, 80) || null,
                        };
                    });
            },
        }),

        dues_and_bills: tool({
            description:
                'Configured dues and bills with their amounts in Ghana cedis, academic year, and which levels they apply to. Use for payment reminders and deadline notices. Always write amounts in the currency given — never assume dollars.',
            inputSchema: z.object({
                activeOnly: z.boolean().default(true),
            }),
            execute: async ({ activeOnly }) => {
                const rows = await readJson<Row[]>(ctx, '/dues-config');
                if (!rows) return failed('the dues configuration');
                return rows
                    .filter((b) => (activeOnly ? b.isActive === true : true))
                    .map((b) => ({
                        item: clip(b.itemName, 80),
                        year: b.year ?? null,
                        amount: b.payableAmount ?? b.amount ?? null,
                        // Stated per row: without it the model guesses, and it
                        // guessed US dollars for a Ghanaian association.
                        currency: 'GHS',
                        levels: Array.isArray(b.levels) ? b.levels : [],
                        active: b.isActive === true,
                    }));
            },
        }),
    };
}
