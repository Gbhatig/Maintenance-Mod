FROM node:22-slim AS base

# Install dependencies only when needed
FROM base AS deps
# Install OpenSSL for Prisma
RUN apt-get update -y && apt-get install -y openssl
WORKDIR /app

# Install dependencies based on the preferred package manager
COPY package.json ./
RUN npm install --legacy-peer-deps

# Rebuild the source code only when needed
FROM base AS builder
RUN apt-get update -y && apt-get install -y openssl
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js telemetry is disabled
ENV NEXT_TELEMETRY_DISABLED=1

# Generate Prisma client and build Next.js app
RUN npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

# Install OpenSSL in the runner as well
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Secrets are NOT baked into the image. Provide them when the container starts, e.g.
#   docker run -e DATABASE_URL=... -e AUTH_SECRET=... -p 3000:3000 <image>
# Required: DATABASE_URL, AUTH_SECRET (16+ characters)
# Sign-in is required by default; AUTH_ENFORCE=false turns it off (local development only).
# Optional: AUTH_ENFORCE, AUTH_COOKIE_SECURE (true behind HTTPS), ALLOW_SYSTEM_FORMAT

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Set the correct permission for prerender cache
RUN mkdir .next
RUN chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Copy prisma if needed for runtime
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma

USER nextjs

EXPOSE 3000

ENV PORT=3000
# set hostname to localhost
ENV HOSTNAME="0.0.0.0"

# server.js is created by next build from the standalone output
CMD ["node", "server.js"]
