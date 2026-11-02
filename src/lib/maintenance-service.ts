import { prisma } from './prisma';

export interface KpiResult {
  availabilityPercent: number;
  mtbfHours: number;
  mttrHours: number;
  pmCompliancePercent: number;
  totalMachines: number;
  totalFailures: number;
  totalUnplannedDowntimeHours: number;
}

export interface BadActorResult {
  machineId: string;
  code: string;
  name: string;
  sectionCode: string;
  criticality: string;
  failureCount: number;
  totalDowntimeHours: number;
  primaryFaultNature: string;
}

export async function generateWoNumber(customCount?: number): Promise<string> {
  const year = new Date().getFullYear();
  const count = typeof customCount === 'number' ? customCount : await prisma.workOrder.count();
  return `WO-${year}-${String(count + 1).padStart(4, '0')}`;
}

export async function calculateMaintenanceKpis(siteId?: string | null): Promise<{
  kpi: KpiResult;
  badActors: BadActorResult[];
}> {
  const siteFilter = siteId && siteId !== 'ALL' ? { siteId } : {};

  // Total machines
  const totalMachines = await prisma.machine.count({
    where: { ...siteFilter, isDeleted: false },
  });

  // Downtime events within last 30 days
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const downtimeEvents = await prisma.downtimeEvent.findMany({
    where: {
      ...siteFilter,
      startedAt: { gte: thirtyDaysAgo },
    },
    include: { machine: true },
  });

  const unplannedEvents = downtimeEvents.filter((d) => d.category === 'BREAKDOWN');
  const totalFailures = unplannedEvents.length;

  let totalUnplannedDowntimeMinutes = 0;
  unplannedEvents.forEach((d) => {
    if (d.durationMin && d.durationMin > 0) {
      totalUnplannedDowntimeMinutes += d.durationMin;
    } else if (d.endedAt && d.startedAt) {
      const diffMs = new Date(d.endedAt).getTime() - new Date(d.startedAt).getTime();
      totalUnplannedDowntimeMinutes += Math.max(0, diffMs / 60000);
    }
  });

  const totalUnplannedDowntimeHours = Math.round((totalUnplannedDowntimeMinutes / 60) * 10) / 10;

  // MTTR: Total Downtime / Total Failures
  const mttrHours =
    totalFailures > 0 ? Math.round((totalUnplannedDowntimeHours / totalFailures) * 10) / 10 : 0;

  // Total operating hours available across machines in 30 days (assuming 24/7 or 16h/day, standard 30 * 24 = 720h per machine)
  const fleetTotalHours = (totalMachines || 1) * 720;
  const uptimeHours = Math.max(0, fleetTotalHours - totalUnplannedDowntimeHours);

  // MTBF: Total Operating Time / Total Failures
  const mtbfHours =
    totalFailures > 0
      ? Math.round((uptimeHours / totalFailures) * 10) / 10
      : Math.round(fleetTotalHours * 10) / 10;

  // Availability %: Uptime / Total Operating Time * 100
  const availabilityPercent =
    fleetTotalHours > 0
      ? Math.round((uptimeHours / fleetTotalHours) * 1000) / 10
      : 100;

  // PM Compliance %: Completed PMs / Total Due PMs
  const totalDuePms = await prisma.pmSchedule.count({
    where: {
      scheduledDate: { gte: thirtyDaysAgo, lte: new Date() },
    },
  });
  const completedPms = await prisma.pmSchedule.count({
    where: {
      scheduledDate: { gte: thirtyDaysAgo, lte: new Date() },
      status: 'COMPLETED',
    },
  });
  const pmCompliancePercent =
    totalDuePms > 0 ? Math.round((completedPms / totalDuePms) * 1000) / 10 : 95.0;

  // Group downtime by machine to identify Bad Actors
  const machineMap = new Map<
    string,
    { machine: any; failureCount: number; downtimeMins: number; reasons: string[] }
  >();

  unplannedEvents.forEach((ev) => {
    if (!ev.machineId) return;
    const existing = machineMap.get(ev.machineId) || {
      machine: ev.machine,
      failureCount: 0,
      downtimeMins: 0,
      reasons: [],
    };
    existing.failureCount += 1;
    const mins =
      ev.durationMin ||
      (ev.endedAt ? (new Date(ev.endedAt).getTime() - new Date(ev.startedAt).getTime()) / 60000 : 60);
    existing.downtimeMins += mins;
    if (ev.reason) existing.reasons.push(ev.reason);
    machineMap.set(ev.machineId, existing);
  });

  const sortedBadActors = Array.from(machineMap.entries())
    .map(([machineId, data]) => ({
      machineId,
      code: data.machine?.name || 'MCH-UNKNOWN',
      name: data.machine?.path || data.machine?.name || 'Machine Asset',
      sectionCode: data.machine?.level ? `SEC-${data.machine.level}` : 'PLANT-1',
      criticality: data.failureCount > 3 ? 'A' : data.failureCount > 1 ? 'B' : 'C',
      failureCount: data.failureCount,
      totalDowntimeHours: Math.round((data.downtimeMins / 60) * 10) / 10,
      primaryFaultNature: data.reasons[0] || 'MECHANICAL_WEAR',
    }))
    .sort((a, b) => b.totalDowntimeHours - a.totalDowntimeHours)
    .slice(0, 10);

  return {
    kpi: {
      availabilityPercent,
      mtbfHours,
      mttrHours,
      pmCompliancePercent,
      totalMachines,
      totalFailures,
      totalUnplannedDowntimeHours,
    },
    badActors: sortedBadActors,
  };
}
