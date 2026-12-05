# Pin the browser and verify release checksums before it reaches production.
FROM debian:trixie-slim AS browser
COPY --from=oven/bun:1.3.11-alpine /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY scripts/install-lightpanda.sh /tmp/install-lightpanda.sh
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get -o Acquire::https::CaInfo=/etc/ssl/certs/ca-certificates.crt update \
    && apt-get -o Acquire::https::CaInfo=/etc/ssl/certs/ca-certificates.crt install -y --no-install-recommends ca-certificates curl \
    && LIGHTPANDA_DOWNLOAD_TIMEOUT=900 sh /tmp/install-lightpanda.sh /usr/local/bin/lightpanda

# Lightpanda requires glibc; Alpine uses musl.
FROM oven/bun:1.3.11
COPY --from=browser /usr/local/bin/lightpanda /usr/local/bin/lightpanda
COPY --from=browser /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
RUN lightpanda version

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json bun.lock ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/worker/package.json ./apps/worker/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/mobile/package.json ./apps/mobile/
COPY packages/apispec/package.json ./packages/apispec/
COPY packages/api-client/package.json ./packages/api-client/

# Install dependencies
RUN bun install --frozen-lockfile --ignore-scripts

# Copy source code
COPY packages/shared ./packages/shared
COPY apps/worker ./apps/worker
COPY tsconfig.json ./
COPY packages/api-client ./packages/api-client
RUN bun run --cwd packages/api-client build

# Build shared package first
RUN bun run --cwd packages/shared build

# Build worker
RUN bun run --cwd apps/worker build

# Expose port
EXPOSE 3001

# Start the application
ARG BUILD_SHA=unknown
ENV BUILD_SHA=$BUILD_SHA
LABEL org.opencontainers.image.revision=$BUILD_SHA
CMD ["bun", "run", "--cwd", "apps/worker", "start:prod"]
