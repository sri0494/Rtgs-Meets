# Build context = repository root. The API lives in ./backend.
FROM node:22-slim AS build
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/package.json backend/package-lock.json* ./
COPY backend/prisma ./prisma
# Reproducible install when a lockfile is committed, otherwise resolve fresh.
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/dist ./dist
USER node
EXPOSE 4000
# Apply pending migrations, then start. Neon: migrations use DIRECT_URL automatically.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
