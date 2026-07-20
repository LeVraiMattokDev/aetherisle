import { PrismaClient } from '@prisma/client';
import { isDev } from '../env.js';

/**
 * A single, shared PrismaClient for the whole process. In development we cache
 * it on `globalThis` so hot-reloads (tsx watch) don't leak a new connection
 * pool on every restart.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: isDev ? ['warn', 'error'] : ['error'],
  });

if (isDev) globalForPrisma.prisma = prisma;
