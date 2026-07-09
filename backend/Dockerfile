# Build context must be the repository root (pnpm workspace needs the root
# lockfile plus every workspace member's package.json to resolve installs).
#   docker build -f backend/Dockerfile -t einsnode-backend .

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
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json ./backend/package.json
COPY backend/prisma ./backend/prisma
COPY frontend/package.json ./frontend/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY backend ./backend
RUN pnpm --filter backend build

# Prune to a self-contained, production-only install (dereferences pnpm's
# symlinked store into real files so the runtime stage needs nothing else).
# `deploy` doesn't run lifecycle scripts, so the generated Prisma client
# (which lives alongside @prisma/client, not as a listed dependency) isn't
# carried over — regenerate it in place against the deployed node_modules.
FROM build AS prod-deps
RUN pnpm --filter backend deploy --prod --legacy /app/deploy \
    && cd /app/deploy && ./node_modules/.bin/prisma generate

FROM node:22-bookworm-slim AS runner
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app/deploy/node_modules ./node_modules
COPY --from=prod-deps /app/deploy/package.json ./package.json
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/backend/assets ./assets
RUN mkdir -p uploads

# Cloud Run injects PORT (defaults to 8080); main.ts already reads
# process.env.PORT, so no override is needed here.
EXPOSE 8080
CMD ["node", "dist/src/main"]
