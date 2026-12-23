# Build context = repository root. One image serves the API and the web app.
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY web ./
RUN npm run build

FROM node:22-slim AS api
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/package.json backend/package-lock.json* ./
COPY backend/prisma ./prisma
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=api /app/node_modules ./node_modules
COPY --from=api /app/package.json ./package.json
COPY --from=api /app/prisma ./prisma
COPY --from=api /app/dist ./dist
COPY --from=web /web/dist ./web-dist
USER node
EXPOSE 4000
# Apply pending migrations, then start. Neon: migrations use DIRECT_URL automatically.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
