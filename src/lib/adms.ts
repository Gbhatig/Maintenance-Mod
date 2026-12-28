/**
 * ADMS ("iclock") push protocol helpers for eSSL / ZKTeco biometric terminals.
 *
 * The terminal (Menu > Comm > ADMS / Cloud Server) talks plain HTTP to:
 *   GET  /iclock/cdata?SN=...&options=all      handshake, we answer with options
 *   POST /iclock/cdata?SN=...&table=ATTLOG     tab-separated attendance lines
 *   GET  /iclock/getrequest?SN=...             heartbeat / asks for commands
 *   POST /iclock/devicecmd?SN=...              results of commands we sent
 *
 * This file holds only pure functions so they can be unit tested without a DB.
 */

export interface ParsedPunch {
  pin: string;
  /** Wall-clock time as the device printed it, "YYYY-MM-DD HH:MM:SS". */
  localTime: string;
  status: number;
  verifyType: number;
  workCode: string | null;
  rawLine: string;
}

const TIME_RE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;

/**
 * Parse an ATTLOG body. Each line: PIN \t TIME \t STATUS \t VERIFY \t WORKCODE \t ...
 * Bad lines are skipped and returned in `rejected` so they can be logged.
 */
export function parseAttlog(body: string): { punches: ParsedPunch[]; rejected: string[] } {
  const punches: ParsedPunch[] = [];
  const rejected: string[] = [];

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const parts = line.split('\t').map((p) => p.trim());
    const [pin, time, status, verify, workCode] = parts;

    if (!pin || !time || !TIME_RE.test(time)) {
      rejected.push(line);
      continue;
    }

    punches.push({
      pin,
      localTime: time,
      status: toInt(status),
      verifyType: toInt(verify),
      workCode: workCode && workCode !== '0' ? workCode : null,
      rawLine: line.slice(0, 255),
    });
  }

  return { punches, rejected };
}

function toInt(value: string | undefined): number {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Offset of an IANA time zone from UTC at a given instant, in minutes
 * (Asia/Kolkata -> 330).
 */
export function timeZoneOffsetMinutes(timeZone: string, at: Date): number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p: Record<string, number> = {};
  for (const part of fmt.formatToParts(at)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - at.getTime()) / 60000);
}

/**
 * Convert the device's local wall-clock time to a UTC Date, using the site's
 * time zone (sites.timezone). The device has no idea of UTC, so this is needed
 * for sites in different zones and for DST.
 */
export function deviceLocalToUtc(localTime: string, timeZone: string): Date {
  const m = TIME_RE.exec(localTime);
  if (!m) throw new Error(`Bad device time: ${localTime}`);
  const [, y, mo, d, h, mi, s] = m.map(Number);
  const naiveUtc = Date.UTC(y, mo - 1, d, h, mi, s);

  // Two passes so times right next to a DST change land on the right offset.
  let offset = timeZoneOffsetMinutes(timeZone, new Date(naiveUtc));
  offset = timeZoneOffsetMinutes(timeZone, new Date(naiveUtc - offset * 60000));
  return new Date(naiveUtc - offset * 60000);
}

/**
 * Text the device expects back from the handshake. Only attendance logs are
 * requested (TransFlag=AttLog): fingerprint/face templates stay on the device.
 */
export function handshakeResponse(opts: {
  serialNo: string;
  attlogStamp?: string | null;
  timeZone: string;
}): string {
  const offsetHours = timeZoneOffsetMinutes(opts.timeZone, new Date()) / 60;
  return [
    `GET OPTION FROM: ${opts.serialNo}`,
    `ATTLOGStamp=${opts.attlogStamp || 'None'}`,
    'OPERLOGStamp=9999',
    'ATTPHOTOStamp=None',
    'ErrorDelay=30',
    'Delay=10',
    'TransTimes=00:00;14:05',
    'TransInterval=1',
    'TransFlag=AttLog',
    `TimeZone=${offsetHours}`,
    'Realtime=1',
    'Encrypt=None',
  ].join('\n');
}

/**
 * Optional network lock: ADMS_ALLOWED_IPS="10.0.0.5,192.168.1." (exact IPs or
 * prefixes). Unset = any source IP; the serial-number check still applies.
 */
export function isAllowedDeviceIp(ip: string | null, allowList = process.env.ADMS_ALLOWED_IPS): boolean {
  if (!allowList || !allowList.trim()) return true;
  if (!ip) return false;
  return allowList
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean)
    .some((entry) => (entry.endsWith('.') ? ip.startsWith(entry) : ip === entry));
}
