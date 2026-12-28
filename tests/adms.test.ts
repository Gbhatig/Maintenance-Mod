import './helpers/alias';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAttlog,
  deviceLocalToUtc,
  handshakeResponse,
  isAllowedDeviceIp,
  timeZoneOffsetMinutes,
} from '../src/lib/adms';

test('parseAttlog reads tab-separated punches and skips junk', () => {
  const body = [
    '1001\t2026-12-28 09:02:11\t0\t15\t0\t0\t0',
    '1002\t2026-12-28 18:30:00\t1\t1\t7',
    '',
    'garbage line',
    '1003\tnot-a-date\t0\t1',
  ].join('\r\n');

  const { punches, rejected } = parseAttlog(body);
  assert.equal(punches.length, 2);
  assert.deepEqual(punches[0], {
    pin: '1001',
    localTime: '2026-12-28 09:02:11',
    status: 0,
    verifyType: 15,
    workCode: null,
    rawLine: '1001\t2026-12-28 09:02:11\t0\t15\t0\t0\t0',
  });
  assert.equal(punches[1].status, 1);
  assert.equal(punches[1].workCode, '7');
  assert.equal(rejected.length, 2);
});

test('deviceLocalToUtc applies the site time zone', () => {
  assert.equal(deviceLocalToUtc('2026-12-28 09:00:00', 'Asia/Kolkata').toISOString(), '2026-12-28T03:30:00.000Z');
  assert.equal(deviceLocalToUtc('2026-12-28 09:00:00', 'Europe/Berlin').toISOString(), '2026-12-28T08:00:00.000Z');
  assert.equal(deviceLocalToUtc('2026-07-01 09:00:00', 'Europe/Berlin').toISOString(), '2026-07-01T07:00:00.000Z');
  assert.throws(() => deviceLocalToUtc('28/12/2026 09:00', 'Asia/Kolkata'));
});

test('timeZoneOffsetMinutes handles fractional offsets', () => {
  assert.equal(timeZoneOffsetMinutes('Asia/Kolkata', new Date('2026-12-28T00:00:00Z')), 330);
});

test('handshakeResponse asks for attendance logs only', () => {
  const text = handshakeResponse({ serialNo: 'ABC123', attlogStamp: null, timeZone: 'Asia/Kolkata' });
  assert.match(text, /^GET OPTION FROM: ABC123/);
  assert.match(text, /ATTLOGStamp=None/);
  assert.match(text, /TransFlag=AttLog/);
  assert.match(text, /TimeZone=5.5/);
});

test('isAllowedDeviceIp supports exact IPs and prefixes', () => {
  assert.equal(isAllowedDeviceIp('1.2.3.4', ''), true);
  assert.equal(isAllowedDeviceIp('192.168.1.50', '192.168.1.'), true);
  assert.equal(isAllowedDeviceIp('10.0.0.5', '192.168.1., 10.0.0.5'), true);
  assert.equal(isAllowedDeviceIp('10.0.0.6', '192.168.1., 10.0.0.5'), false);
  assert.equal(isAllowedDeviceIp(null, '10.0.0.5'), false);
});
