# ms_sports (NestJS).
# deps:    dependencies only (also the base of docker-compose.dev.yml, hot reload).
# build:   compiles TypeScript and drops dev dependencies.
# runtime: only dist + production deps (default target).
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
EXPOSE 3001
# Pending migrations run on start-up when DB_MIGRATIONS_RUN=true (see app.module.ts).
CMD ["node", "dist/main"]
