import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { resolve } from 'node:path';
// npm workspaces launch this API with apps/api as process.cwd().
config({ path: resolve(process.cwd(), '../../.env') });
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});
