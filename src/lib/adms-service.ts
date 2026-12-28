import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { deviceLocalToUtc, isAllowedDeviceIp, parseAttlog } from '@/lib/adms';

export function textResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

export function clientIp(request: NextRequest): string | null {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return request.headers.get('x-real-ip') || request.ip || null;
}

/**
 * Looks up the terminal by its serial number and records that it was seen.
 * Returns null for unknown, disabled or IP-blocked devices.
 */
export async function authorizeDevice(request: NextRequest) {
  const serialNo = request.nextUrl.searchParams.get('SN')?.trim();
  if (!serialNo) return null;

  const ip = clientIp(request);
  if (!isAllowedDeviceIp(ip)) {
    console.warn(`[adms] refused device ${serialNo} from ${ip}: IP not in ADMS_ALLOWED_IPS`);
    return null;
  }

  const device = await prisma.biometricDevice.findUnique({
    where: { serialNo },
    include: { site: { select: { id: true, timezone: true } } },
  });
  if (!device || !device.isActive) {
    console.warn(`[adms] refused unknown or inactive device ${serialNo} from ${ip}`);
    return null;
  }

  await prisma.biometricDevice.update({
    where: { id: device.id },
    data: { lastSeenAt: new Date(), lastIp: ip },
  });
  return device;
}

/**
 * Stores ATTLOG lines. Device user IDs are matched to employees.emp_code;
 * unmatched punches are kept with employee_id = null.
 * Re-sent lines are ignored thanks to the unique key (device, pin, time).
 */
export async function ingestAttlog(
  device: { id: string; siteId: string; site: { timezone: string } },
  body: string,
  stamp: string | null
): Promise<{ received: number; stored: number; rejected: number }> {
  const { punches, rejected } = parseAttlog(body);
  if (rejected.length) console.warn(`[adms] ${rejected.length} unreadable ATTLOG line(s)`, rejected.slice(0, 5));

  if (punches.length) {
    const pins = Array.from(new Set(punches.map((p) => p.pin)));
    const employees = await prisma.employee.findMany({
      where: { empCode: { in: pins }, isDeleted: false },
      select: { id: true, empCode: true },
    });
    const byCode = new Map<string, string>(employees.map((e: { id: string; empCode: string }) => [e.empCode, e.id]));
    const timeZone = device.site.timezone || 'Asia/Kolkata';

    const result = await prisma.attendancePunch.createMany({
      data: punches.map((p) => ({
        deviceId: device.id,
        siteId: device.siteId,
        employeeId: byCode.get(p.pin) ?? null,
        pin: p.pin,
        punchTime: deviceLocalToUtc(p.localTime, timeZone),
        status: p.status,
        verifyType: p.verifyType,
        workCode: p.workCode,
        rawLine: p.rawLine,
      })),
      skipDuplicates: true,
    });

    if (stamp) {
      await prisma.biometricDevice.update({ where: { id: device.id }, data: { attlogStamp: stamp } });
    }
    return { received: punches.length, stored: result.count, rejected: rejected.length };
  }

  return { received: 0, stored: 0, rejected: rejected.length };
}

/** Links earlier punches whose pin now matches an employee's emp_code. */
export async function relinkUnmatchedPunches(): Promise<number> {
  const unmatched = await prisma.attendancePunch.findMany({
    where: { employeeId: null },
    select: { pin: true },
    distinct: ['pin'],
  });
  if (!unmatched.length) return 0;

  const employees = await prisma.employee.findMany({
    where: { empCode: { in: unmatched.map((u: { pin: string }) => u.pin) }, isDeleted: false },
    select: { id: true, empCode: true },
  });

  let linked = 0;
  for (const e of employees) {
    const r = await prisma.attendancePunch.updateMany({
      where: { employeeId: null, pin: e.empCode },
      data: { employeeId: e.id },
    });
    linked += r.count;
  }
  return linked;
}
