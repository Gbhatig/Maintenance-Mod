import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { relinkUnmatchedPunches } from '@/lib/adms-service';

/**
 * Raw punches. Query: site_id, employee_id, from, to (ISO dates), unmatched=true
 * (only punches whose device user ID matched no emp_code).
 */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const q = request.nextUrl.searchParams;
    const where: any = {};
    const siteId = q.get('site_id');
    if (siteId && siteId !== 'ALL') where.siteId = siteId;
    if (q.get('employee_id')) where.employeeId = q.get('employee_id');
    if (q.get('unmatched') === 'true') where.employeeId = null;

    const from = q.get('from');
    const to = q.get('to');
    if (from || to) {
      where.punchTime = {};
      if (from) where.punchTime.gte = new Date(from);
      if (to) where.punchTime.lte = new Date(to);
    }

    const take = Math.min(Number(q.get('limit')) || 500, 5000);
    const punches = await prisma.attendancePunch.findMany({
      where,
      include: {
        employee: { select: { id: true, empCode: true, name: true } },
        // No serial number: it is all a terminal needs to send punches.
        device: { select: { id: true, name: true } },
      },
      orderBy: { punchTime: 'desc' },
      take,
    });
    return NextResponse.json({ data: punches, total: punches.length, success: true });
  } catch (error: any) {
    return NextResponse.json({ error: { code: 'SERVER_ERROR', message: error.message } }, { status: 500 });
  }
}

/** POST = link earlier unmatched punches to employees created since. */
export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const linked = await relinkUnmatchedPunches();
    return NextResponse.json({ data: { linked }, success: true });
  } catch (error: any) {
    return NextResponse.json({ error: { code: 'SERVER_ERROR', message: error.message } }, { status: 500 });
  }
}
