# Process types for the buildpack image. Both services run this one image and
# pick a process; `web` is the default the builder uses when none is given.
#
# Direct `node` invocations rather than `pnpm --filter … start`, per Google's
# guidance to keep the package manager out of the runtime path — it saves a
# process and avoids pnpm resolving the workspace on every cold start.
#
# The web entrypoint is nested under apps/web because Next's standalone output
# mirrors the workspace path. apps/web/scripts/pack-standalone.mjs copies the
# static assets and public/ in, so that directory is self-contained.
web: node apps/web/.next/standalone/apps/web/server.js
server: node apps/server/dist/src/main
