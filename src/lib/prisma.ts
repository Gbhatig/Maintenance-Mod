import { PrismaClient } from '@prisma/client';

const globalForPrisma = global as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? [] : [],
  });
}

// In dev mode, hot reloads can retain a stale PrismaClient missing newly generated models.
const cached = globalForPrisma.prisma;
const isStale = cached && !(cached as any).employeeUser;

export const prisma = !cached || isStale ? createPrismaClient() : cached;

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
