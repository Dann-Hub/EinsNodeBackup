/**
 * Minimal logging wrapper around `console`.
 *
 * In development, all methods forward to the matching `console.*` call with a
 * consistent `[EinsNode]` prefix. In production, `info` is a no-op (routine
 * logs shouldn't spam the browser console) while `warn`/`error` stay active
 * since they're still useful in devtools and could later be piped to a
 * monitoring service.
 *
 * Intentionally has zero dependencies - do not add one.
 */

const PREFIX = '[EinsNode]';

const isProduction = process.env.NODE_ENV === 'production';

export const logger = {
    info: (...args: unknown[]) => {
        if (isProduction) return;
        console.log(PREFIX, ...args);
    },
    warn: (...args: unknown[]) => {
        console.warn(PREFIX, ...args);
    },
    error: (...args: unknown[]) => {
        console.error(PREFIX, ...args);
    },
};
