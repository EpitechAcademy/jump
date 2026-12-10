# The Bun every stage runs. A copy of `packageManager` in package.json, which is
# what CI's setup-bun reads: a Dockerfile cannot read package.json, so
# `bun run lint:bun-pin` (scripts/check-bun-pin.sh) fails when the two differ,
# and CI keeps testing the runtime that ships.
#
# Never below 1.3.14: the CMS welcome-image pipeline uses the built-in Bun.Image
# API (added in 1.3.14) instead of a native module like sharp, which avoids the
# musl/prebuilt-binary friction of native addons on this Alpine base.
ARG BUN_VERSION=1.4.4

# ── Dependencies, in two sets ──────────────────────────────────────────────
#
# What an install needs, and nothing else: the manifest, the lockfile, and the
# schema, because `postinstall` generates the Prisma client from it.
FROM oven/bun:${BUN_VERSION}-alpine AS manifest

ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true

WORKDIR /app

COPY package.json bun.lock ./
COPY prisma ./prisma

# Everything, for the build and for the generator.
FROM manifest AS deps
RUN bun install --frozen-lockfile

# What the running app imports, for the runtime image. adapter-node bundles every
# devDependency into `build/` and leaves `dependencies` to be resolved at run
# time, so this set is exactly what the server can reach, plus `prisma`, whose
# CLI the CMD runs. The image used to carry the whole 1 GB tree (Vite, vitest,
# Playwright, svelte-check), which made every deploy export, push and pull it
# (#569). BuildKit runs this install while the build below compiles.
FROM manifest AS prod-deps
RUN bun install --frozen-lockfile --production

# ── Step 1: Build the application ──────────────────────────────────────────
FROM deps AS builder

COPY . .
# The commit becomes the app's version (vite.config.ts). Declared after the
# install so a new commit does not invalidate its cache.
ARG GIT_SHA
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" BETTER_AUTH_SECRET="build-placeholder" bun run build

# ── Step 2: The generator's image, built with `--target seeder` ────────────
#
# It exists because the generator cannot run in the runtime image below, and must
# not be made to. It reaches `src/lib/domain` by relative path on purpose ("the
# domain is imported, never restated"), and the runtime image ships the built app
# and no source at all. Copying `src/` into it would trade that invariant away
# for one tool, and the breakage would be invisible until somebody added an import
# plain Bun cannot resolve (a SvelteKit `$app/*` module, a Vite `?raw` file) to a
# module the generator reaches: the image would still build, and only the seed
# would fail, only in the cluster.
#
# And it has to run INSIDE the cluster rather than through a port-forward from
# somebody's machine, because `scripts/seed/guard.ts` matches `--env` against the
# connection string. A port-forwarded URL reads `localhost`, carries no marker
# for staging, and `--env staging` is refused - so seeding staging from outside
# would mean passing `--env dev`, which is working around the strictest gate in
# the generator rather than using it.
#
# `src/lib` whole, rather than the three subtrees the generator reaches today
# (`domain`, `validation`, and `content`, which it reads off the disk rather than
# importing): a list of three goes stale the first time a scenario reaches for a
# fourth, and it goes stale silently. This is a tool image that runs once and
# exits, so carrying components it never reads costs less than a list somebody
# has to keep in step.
#
# It starts from `deps`, not from `builder`: the generator runs sources, never
# the built app, so its image does not wait for a build it would not use.
FROM oven/bun:${BUN_VERSION}-alpine AS seeder

# The same patch posture as the runtime image: every build takes Alpine's
# latest fixes.
RUN apk upgrade --no-cache

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY src/lib ./src/lib

USER bun

# The Job supplies the arguments: `--env staging --profile staging --today <date>`.
# None of them are defaulted here, because the generator refuses to guess a
# target and refuses to read the wall clock, and an ENTRYPOINT carrying either
# would be the place those refusals quietly stopped applying.
ENTRYPOINT ["bun", "run", "scripts/seed/index.ts"]

# ── Step 3: Runtime image ──────────────────────────────────────────────────
FROM oven/bun:${BUN_VERSION}-alpine

WORKDIR /app

# Patch OS-level vulnerabilities and install Chromium dependencies
RUN apk upgrade --no-cache && apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    tzdata

ENV TZ=Europe/Paris
ENV NODE_ENV=production

# ENV VARIABLES SO THAT PUPPETEER USES ALPINE'S CHROMIUM
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# The production dependencies, the built app, and what `migrate deploy` and the
# operational scripts read.
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/build ./build
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts

# Use the pre-existing 'bun' user for security
USER bun

# EXPOSE is documented; the PORT env var will still be used by the adapter
EXPOSE 3030

# Run migrations then start the server
CMD ["sh", "-c", "bunx prisma migrate deploy && bun ./build/index.js"]
