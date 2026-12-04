# Backend image (hackathon template).
#
# Two stages keep the final image small and free of build tools:
#   1. "build"   installs everything and compiles TypeScript to dist/
#   2. "runtime" contains only production dependencies + compiled code
#
# Security choices:
#   - runs as the built-in non-root user `node`
#   - no secrets are baked into the image; they come from the environment
#   - the database lives in /data, which is a volume (see docker-compose.yml)

# ---------- stage 1: build ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app

# Install dependencies first so Docker can cache this layer.
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# Drop devDependencies (TypeScript, Vitest, ...) before copying to runtime.
RUN npm prune --omit=dev

# ---------- stage 2: runtime ----------
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DB_PATH=/data/hackapp.db
WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./

# The database folder must be writable by the non-root user.
RUN mkdir -p /data && chown node:node /data
VOLUME /data

# Never run the server as root.
USER node

EXPOSE 3000

# Docker marks the container unhealthy if /health stops answering.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/server.js"]
