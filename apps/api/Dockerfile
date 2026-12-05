# Use Bun Alpine image
FROM oven/bun:1.3.11-alpine

# Set working directory
WORKDIR /app

# Copy root package.json and bun.lock
COPY package.json bun.lock ./

# Copy workspace package.json files
COPY packages/shared/package.json ./packages/shared/
COPY packages/api-client/package.json ./packages/api-client/
COPY apps/api/package.json ./apps/api/
COPY apps/worker/package.json ./apps/worker/
COPY apps/web/package.json ./apps/web/
COPY apps/mobile/package.json ./apps/mobile/
COPY packages/apispec/package.json ./packages/apispec/

# Install dependencies; workspace builds run explicitly after their source is copied.
RUN bun install --frozen-lockfile --ignore-scripts

# Build the generated contract before its shared-service consumers.
COPY packages/api-client ./packages/api-client
RUN bun run --cwd packages/api-client build

# Copy shared package source and build it
COPY packages/shared ./packages/shared
COPY tsconfig.json ./
RUN bun run --cwd packages/shared build

# Copy API package source  
COPY apps/api ./apps/api

# Build API package (with reference to built shared package)
RUN bun run --cwd apps/api build

# Expose port
EXPOSE 3000

# Start the application
ARG BUILD_SHA=unknown
ENV BUILD_SHA=$BUILD_SHA
LABEL org.opencontainers.image.revision=$BUILD_SHA
CMD ["bun", "run", "--cwd", "apps/api", "start"]
