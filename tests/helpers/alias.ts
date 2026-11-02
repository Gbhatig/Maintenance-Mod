/**
 * Lets tests import route files that use the "@/..." path alias, and swaps
 * '@/lib/prisma' for the in-memory fake. Import this file FIRST in a test.
 */
import path from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Module = require('node:module');
const original = Module._resolveFilename;
const srcDir = path.resolve(__dirname, '../../src');
const prismaMock = path.resolve(__dirname, 'prisma-mock.ts');

Module._resolveFilename = function (request: string, ...rest: unknown[]) {
  if (request === '@/lib/prisma') return prismaMock;
  if (request.startsWith('@/')) {
    return original.call(this, path.join(srcDir, request.slice(2)), ...rest);
  }
  return original.call(this, request, ...rest);
};
