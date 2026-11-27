# Multi-stage Dockerfile for BreatheWise AI on Google Cloud Run
# Stage 1: Build client
FROM node:20-slim AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Build server
FROM node:20-slim AS server-builder
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

# Stage 3: Production runner
FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

# Install production server dependencies only
COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev

# Copy compiled server code
COPY --from=server-builder /app/server/dist ./server/dist

# Copy compiled client assets for Express static hosting
COPY --from=client-builder /app/client/dist ./client/dist

# Use non-root node user for container security
USER node

EXPOSE 8080

CMD ["node", "server/dist/server.js"]
