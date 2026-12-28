import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { calculateMaintenanceKpis } from '@/lib/maintenance-service';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');

    const result = await calculateMaintenanceKpis(siteId);

    // Also fetch machine fleet status
    const siteFilter = siteId && siteId !== 'ALL' ? { siteId } : {};
    const machines = await prisma.machine.findMany({
      where: { ...siteFilter, isDeleted: false },
      select: {
        id: true,
        name: true,
        level: true,
        path: true,
      },
      take: 50,
    });

    const activeDownEvents = await prisma.downtimeEvent.findMany({
      where: { endedAt: null },
      select: { machineId: true },
    });
    const downMachineIds = new Set(activeDownEvents.map((d) => d.machineId));

    const formattedMachines = machines.map((m) => ({
      id: m.id,
      code: m.name,
      name: m.path || m.name,
      criticality: m.level === 0 ? 'A' : m.level === 1 ? 'B' : 'C',
      liveStatus: downMachineIds.has(m.id) ? 'DOWN' : 'RUNNING',
    }));

    return NextResponse.json({
      success: true,
      data: {
        kpi: result.kpi,
        badActors: result.badActors,
        machines: formattedMachines,
      },
    });
  } catch (error: any) {
    console.error('Error calculating maintenance KPIs:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}
