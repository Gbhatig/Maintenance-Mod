import { NextRequest } from 'next/server';
import { authorizeDevice, textResponse } from '@/lib/adms-service';

export const dynamic = 'force-dynamic';

/** Results of commands sent through /iclock/getrequest. Logged only for now. */
export async function POST(request: NextRequest) {
  try {
    const device = await authorizeDevice(request);
    if (!device) return textResponse('Device not registered', 401);
    console.info(`[adms] ${device.serialNo} command result:`, (await request.text()).slice(0, 500));
    return textResponse('OK');
  } catch (error) {
    console.error('[adms] devicecmd failed', error);
    return textResponse('ERROR', 500);
  }
}
