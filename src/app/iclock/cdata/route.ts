import { NextRequest } from 'next/server';
import { handshakeResponse } from '@/lib/adms';
import { authorizeDevice, ingestAttlog, textResponse } from '@/lib/adms-service';

export const dynamic = 'force-dynamic';

/** Handshake: the terminal asks which data to send. */
export async function GET(request: NextRequest) {
  try {
    const device = await authorizeDevice(request);
    if (!device) return textResponse('Device not registered', 401);

    return textResponse(
      handshakeResponse({
        serialNo: device.serialNo,
        attlogStamp: device.attlogStamp,
        timeZone: device.site.timezone || 'Asia/Kolkata',
      })
    );
  } catch (error) {
    console.error('[adms] handshake failed', error);
    return textResponse('ERROR', 500);
  }
}

/** Data upload. Only ATTLOG is stored; anything else is acknowledged and dropped. */
export async function POST(request: NextRequest) {
  try {
    const device = await authorizeDevice(request);
    if (!device) return textResponse('Device not registered', 401);

    const params = request.nextUrl.searchParams;
    const table = (params.get('table') || '').toUpperCase();
    const body = await request.text();

    if (table === 'ATTLOG') {
      const r = await ingestAttlog(device, body, params.get('Stamp'));
      console.info(`[adms] ${device.serialNo}: ${r.received} punch(es), ${r.stored} new, ${r.rejected} unreadable`);
      // The device counts this as "accepted"; a 500 makes it retry later.
      return textResponse(`OK: ${r.received}`);
    }

    // OPERLOG, ATTPHOTO, user/template uploads: not stored (biometrics stay on the device).
    return textResponse('OK');
  } catch (error) {
    console.error('[adms] upload failed', error);
    return textResponse('ERROR', 500);
  }
}
