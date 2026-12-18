import { NextResponse } from 'next/server';

/**
 * Turn an unexpected error in an API route into a clear response.
 *
 * - Broken JSON in the request body -> 400 INVALID_JSON
 * - Unique value already used (Prisma P2002) -> 409 DUPLICATE
 * - Record not found (P2025) -> 404 NOT_FOUND
 * - Points at a record that does not exist (P2003) -> 400 INVALID_REFERENCE
 * - Anything else -> 500 with a generic message. The real error is logged on the
 *   server and never sent to the browser (it can contain SQL and table names).
 */
export function apiErrorResponse(error: any, fallbackMessage = 'Something went wrong. Please try again.') {
  if (error instanceof SyntaxError || error?.name === 'SyntaxError') {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON' } },
      { status: 400 }
    );
  }
  switch (error?.code) {
    case 'P2002': {
      const target = error?.meta?.target;
      const fields = Array.isArray(target) ? target.join(', ') : typeof target === 'string' ? target : '';
      const nice = fields.replace(/_key$/, '').replace(/^[a-z_]+?_(?=[a-z_]+$)/, '');
      return NextResponse.json(
        {
          error: {
            code: 'DUPLICATE',
            message: nice ? `A record with this ${nice.replace(/_/g, ' ')} already exists.` : 'This record already exists.',
          },
        },
        { status: 409 }
      );
    }
    case 'P2025':
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Record not found' } }, { status: 404 });
    case 'P2003':
      return NextResponse.json(
        { error: { code: 'INVALID_REFERENCE', message: 'A linked record (site, item, warehouse, ...) does not exist.' } },
        { status: 400 }
      );
  }
  console.error('[api] unexpected error:', error);
  const isInternalRuntimeError =
    error instanceof TypeError ||
    error instanceof ReferenceError ||
    /Cannot read properties of|is not a function|is not defined/i.test(String(error?.message || ''));
  return NextResponse.json(
    {
      error: {
        code: 'SERVER_ERROR',
        message: isDatabaseError(error) || isInternalRuntimeError ? fallbackMessage : error?.message || fallbackMessage,
      },
    },
    { status: 500 }
  );
}

/** Errors from Prisma or the SQL driver: their text names tables and SQL, so it stays on the server. */
function isDatabaseError(error: any): boolean {
  const name = String(error?.name || '');
  const msg = String(error?.message || '');
  return (
    name.startsWith('PrismaClient') ||
    /^P\d{4}$/.test(String(error?.code || '')) ||
    /invalid `[^`]*prisma|SQL|ER_[A-Z_]+|sqlState|Unknown column|Table '/i.test(msg)
  );
}
