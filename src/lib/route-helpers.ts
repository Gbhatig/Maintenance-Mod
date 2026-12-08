import { NextResponse } from 'next/server';
import { StockError } from './stock-service';
import { PermissionError } from './employee-provisioning-service';

/** Thrown inside a transaction to roll it back and answer with a specific HTTP response. */
export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

/** Turn anything thrown by a stock route into a JSON error response. */
export function errorResponse(error: any, label: string): NextResponse {
  if (error instanceof HttpError || error instanceof StockError) {
    const fields = (error as any).fields;
    return NextResponse.json(
      { error: { code: error.code, message: error.message, ...(fields ? { fields } : {}) } },
      { status: error.status }
    );
  }
  if (error instanceof PermissionError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          moduleKey: error.moduleKey,
          capability: error.capability,
        },
      },
      { status: error.status }
    );
  }
  console.error(`Error in ${label}:`, error);
  return NextResponse.json(
    { error: { code: 'SERVER_ERROR', message: error?.message ?? 'Unexpected error' } },
    { status: 500 }
  );
}
