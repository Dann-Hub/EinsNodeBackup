# Build context must be the repository root (pnpm workspace needs the root
# lockfile plus every workspace member's package.json to resolve installs).
#   docker build -f frontend/Dockerfile \
#     --build-arg NEXT_PUBLIC_BACKEND_API_URL=https://api.example.com/api \
#     -t einsnode-frontend .

FROM node:22-bookworm-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

FROM base AS deps
# openssl is required for Prisma to detect the right engine target: a
# root `pnpm install` also runs the backend workspace member's postinstall
# (`prisma generate`), which needs its schema present too.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
COPY backend/prisma ./backend/prisma
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY frontend ./frontend
# NEXT_PUBLIC_* vars are inlined into the client bundle at build time, so
# this must be supplied as a build arg, not just a runtime env var.
ARG NEXT_PUBLIC_BACKEND_API_URL
ENV NEXT_PUBLIC_BACKEND_API_URL=$NEXT_PUBLIC_BACKEND_API_URL
# "Sign in with Google" OAuth client id; when unset the login page simply
# doesn't render the Google button.
ARG NEXT_PUBLIC_GOOGLE_SIGNIN_CLIENT_ID
ENV NEXT_PUBLIC_GOOGLE_SIGNIN_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_SIGNIN_CLIENT_ID
# Google Picker widget (gallery Drive file picking): Picker API key +
# Cloud project number of the OAuth client's project.
ARG NEXT_PUBLIC_GOOGLE_PICKER_API_KEY
ENV NEXT_PUBLIC_GOOGLE_PICKER_API_KEY=$NEXT_PUBLIC_GOOGLE_PICKER_API_KEY
ARG NEXT_PUBLIC_GOOGLE_APP_ID
ENV NEXT_PUBLIC_GOOGLE_APP_ID=$NEXT_PUBLIC_GOOGLE_APP_ID
# Destination of next.config's same-origin /api rewrite. Next evaluates
# rewrites() during `next build` and bakes the result into the routes
# manifest, so a runtime-only env var never reaches it — the proxy silently
# kept its localhost dev default and every proxied call 500'd with
# ECONNREFUSED 127.0.0.1:3001. It is still set at runtime as well, for the
# server code that reads it per request (public-api.ts, ai-auth.ts).
ARG BACKEND_INTERNAL_API_URL
ENV BACKEND_INTERNAL_API_URL=$BACKEND_INTERNAL_API_URL
RUN pnpm --filter frontend build

# next.config.ts sets output: 'standalone'. In a pnpm workspace this places
# server.js at .next/standalone/frontend/server.js (mirroring the monorepo
# path) with hoisted deps at .next/standalone/node_modules; static assets
# and public/ are excluded from tracing and must be copied in separately.
FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/frontend/.next/standalone ./
COPY --from=build /app/frontend/.next/static ./frontend/.next/static
COPY --from=build /app/frontend/public ./frontend/public

# Cloud Run injects PORT (defaults to 8080); Next's standalone server.js
# already reads process.env.PORT.
EXPOSE 8080
CMD ["node", "frontend/server.js"]
