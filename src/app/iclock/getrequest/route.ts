import { NextRequest } from 'next/server';
import { authorizeDevice, textResponse } from '@/lib/adms-service';

export const dynamic = 'force-dynamic';

/**
 * Heartbeat. The terminal polls this every few seconds and runs any command in
 * the reply (e.g. "C:1:DATA QUERY ATTLOG ..."). No command queue yet, so "OK".
 */
export async function GET(request: NextRequest) {
  try {
    const device = await authorizeDevice(request);
    if (!device) return textResponse('Device not registered', 401);
    return textResponse('OK');
  } catch (error) {
    console.error('[adms] getrequest failed', error);
    return textResponse('ERROR', 500);
  }
}
