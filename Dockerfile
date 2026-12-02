# ---------- Stage 1: build the React app ----------
FROM node:22-alpine AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---------- Stage 2: the small image we actually run ----------
# Only the server, its production dependencies and the built static files.
# Vite and the React source stay behind in stage 1.
FROM node:22-alpine
WORKDIR /app
COPY server/package*.json server/
RUN npm ci --prefix server --omit=dev
COPY server/src server/src
COPY server/scripts server/scripts
COPY --from=client /app/client/dist client/dist

ENV NODE_ENV=production PORT=4000 DB_PATH=/app/data/db.json
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 4000
CMD ["node", "server/src/index.js"]
