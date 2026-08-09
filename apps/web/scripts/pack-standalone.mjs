/**
 * Makes the Next standalone output self-contained.
 *
 * `output: 'standalone'` deliberately excludes static assets and public/ from
 * file tracing, so `.next/standalone/<workspace path>/server.js` cannot serve
 * a page on its own — something has to copy them in. Until now that was the
 * Dockerfile's job, which meant the standalone tree was only ever complete
 * inside an image. Buildpacks have no such step, so the packaging moves here
 * and the build produces a directory that runs anywhere:
 *
 *   node apps/web/.next/standalone/apps/web/server.js
 *
 * Idempotent, so re-running a cached build is harmless.
 */

import { cp, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));

// Mirrors the workspace path, which is how Next lays out standalone in a
// monorepo — apps/web here, and why the runtime entrypoint is nested.
const standaloneApp = join(appDir, '.next', 'standalone', 'apps', 'web');

const exists = async (p) => {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
};

if (!(await exists(standaloneApp))) {
  // Not a standalone build (e.g. output was changed) — nothing to package.
  console.log('[pack-standalone] no standalone output; skipping');
  process.exit(0);
}

for (const [from, to] of [
  [join(appDir, '.next', 'static'), join(standaloneApp, '.next', 'static')],
  [join(appDir, 'public'), join(standaloneApp, 'public')],
]) {
  if (await exists(from)) {
    await cp(from, to, { recursive: true, force: true });
    console.log(`[pack-standalone] copied ${from.replace(appDir, '.')} -> standalone`);
  }
}
