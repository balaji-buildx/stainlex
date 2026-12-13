# The image for `stainlex monitor daemon` (F48, design §8.3). Build it by hand from the repository root, after
# `pnpm seed:deno` has filled `.cache/deno-dir`:
#
#   docker build -f docker/monitor/Dockerfile -t stainlex-monitor .
#
# Builds and pushes are manual, never part of the tests or CI. No secret is baked in: the Slack webhook and the API
# tokens reach the container only as environment variables at run time (see compose.example.yml).

# Every stage is pinned to linux/amd64: the Deno pins (packages/monitor/src/constants/deno-pins.constant.ts) have no arm64 Linux build, so an arm64 image would fail every scripted check.
# --- Deno: the version and the zip hash come from the pins constant, so there is one pin ----------------------------
FROM --platform=linux/amd64 node:24.22.2-bookworm AS deno
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
COPY packages/monitor/src/constants/deno-pins.constant.ts /seed/deno-pins.constant.ts
RUN set -eu; \
    pin() { node --input-type=module -e "const { denoPins: seed } = await import('/seed/deno-pins.constant.ts'); const linux = seed.platforms.find((p) => p.platform === 'linux' && p.arch === 'x64'); console.log($1)"; }; \
    url="$(pin 'seed.releaseUrl + "/" + linux.asset')"; \
    sha="$(pin 'linux.sha256')"; \
    curl -fsSL -o /tmp/deno.zip "$url"; \
    echo "$sha  /tmp/deno.zip" | sha256sum -c -; \
    unzip -q /tmp/deno.zip -d /out

# --- Build: install and compile the CLI from this checkout -------------------------------------------------------
FROM --platform=linux/amd64 node:24.22.2-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter "@stainlex/cli..." build

# --- Runtime ------------------------------------------------------------------------------------------------------
FROM --platform=linux/amd64 node:24.22.2-bookworm-slim
ENV NODE_ENV=production \
    DENO_DIR=/opt/deno-dir \
    STAINLEX_DENO_DIR=/opt/deno-dir
COPY --from=deno /out/deno /usr/local/bin/deno
COPY --from=build --chown=node:node /app /app
# The seeded script-library cache (the directory STAINLEX_DENO_DIR names, default .cache/deno-dir).
COPY --chown=node:node .cache/deno-dir /opt/deno-dir
# The sandbox shim (packages/monitor/sandbox/runscope-shim.ts) and the workflow templates
# (packages/monitor/templates/) ride along with /app: the CLI reads both at run time.
RUN mkdir -p /state /work/monitors && chown -R node:node /state /work
USER node
WORKDIR /work
VOLUME /state
ENTRYPOINT ["node", "/app/apps/cli/dist/main.js", "monitor", "daemon", "--state", "/state/state.json"]
