import { createFakeDb } from './fake-db';

export const db = createFakeDb();
export const prisma = db.prisma;
