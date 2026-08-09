# Build context must be the repository root (pnpm workspace needs the root
# lockfile plus every workspace member's package.json to resolve installs).
#   docker build -f apps/server/Dockerfile -t einsnode-backend .

FROM node:22-bookworm-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

FROM base AS deps
# bcrypt needs a toolchain to rebuild its native binding if no prebuilt
# binary matches this image's platform/Node ABI. openssl is required for
# Prisma to detect the right engine target at generate time.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ openssl \
    && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/server/package.json ./apps/server/package.json
COPY apps/server/prisma ./apps/server/prisma
COPY apps/web/package.json ./apps/web/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY apps/server ./apps/server
# turbo, not `pnpm --filter`, so the root scripts and the image build the
# same way. The cache is empty in a fresh container, so this is a plain
# build — turbo.json's env keys matter only if remote caching is enabled
# later, which is exactly when getting them wrong would be dangerous.
RUN pnpm exec turbo run build --filter=server

# Prune to a self-contained, production-only install (dereferences pnpm's
# symlinked store into real files so the runtime stage needs nothing else).
# `deploy` doesn't run lifecycle scripts, so the generated Prisma client
# (which lives alongside @prisma/client, not as a listed dependency) isn't
# carried over — regenerate it in place against the deployed node_modules.
FROM build AS prod-deps
RUN pnpm --filter server deploy --prod --legacy /app/deploy \
    && cd /app/deploy && ./node_modules/.bin/prisma generate

FROM node:22-bookworm-slim AS runner
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app/deploy/node_modules ./node_modules
COPY --from=prod-deps /app/deploy/package.json ./package.json
COPY --from=build /app/apps/server/dist ./dist
COPY --from=build /app/apps/server/assets ./assets

# Cloud Run injects PORT (defaults to 8080); main.ts already reads
# process.env.PORT, so no override is needed here.
EXPOSE 8080
CMD ["node", "dist/src/main"]
