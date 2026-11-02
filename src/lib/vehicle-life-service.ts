import { prisma } from '@/lib/prisma';

export interface CalculatedItemLife {
  hoursUsed: number;
  remainingHours: number;
  hoursConsumedPct: number;
  calendarDaysUsed: number;
  calendarConsumedPct: number | null;
  governingConsumedPct: number;
  nextReplacementMeter: number;
  status: 'NORMAL' | 'DUE_SOON' | 'DUE_NOW' | 'OVERDUE' | 'LIFE_EXPIRED' | 'REMOVED' | 'REPLACED' | 'FAILED';
  isDue: boolean;
  isOverdue: boolean;
}

export interface FailureClassification {
  actualLifeHours: number;
  lifeAchievedPct: number;
  isPremature: boolean;
  prematureLossHours: number;
}

/**
 * Pure calculation logic for hour-based and calendar-based item service life.
 */
export function calculateItemLife(params: {
  installMeter: number;
  expectedLifeHours: number;
  currentMeter: number;
  warningThresholdPct?: number;
  installedAt: Date | string;
  maxCalendarDays?: number | null;
  asOfDate?: Date;
  isRemoved?: boolean;
  removeMeter?: number | null;
  status?: string;
}): CalculatedItemLife {
  const {
    installMeter,
    expectedLifeHours,
    currentMeter,
    warningThresholdPct = 80,
    installedAt,
    maxCalendarDays,
    asOfDate = new Date(),
    isRemoved = false,
    removeMeter,
    status: currentStatus,
  } = params;

  if (expectedLifeHours <= 0) {
    throw new Error('Expected life hours must be greater than zero');
  }

  const meterToUse = isRemoved && removeMeter != null ? removeMeter : currentMeter;
  const hoursUsed = Math.max(0, Number((meterToUse - installMeter).toFixed(2)));
  const remainingHours = Math.max(0, Number((expectedLifeHours - hoursUsed).toFixed(2)));
  const hoursConsumedPct = Number(((hoursUsed / expectedLifeHours) * 100).toFixed(2));
  const nextReplacementMeter = Number((installMeter + expectedLifeHours).toFixed(2));

  // Calendar calculations if dual-condition tracking is enabled
  const installDate = new Date(installedAt);
  const diffTime = Math.max(0, asOfDate.getTime() - installDate.getTime());
  const calendarDaysUsed = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  let calendarConsumedPct: number | null = null;
  if (maxCalendarDays && maxCalendarDays > 0) {
    calendarConsumedPct = Number(((calendarDaysUsed / maxCalendarDays) * 100).toFixed(2));
  }

  // Whichever replacement condition occurs first (hours vs calendar days)
  const governingConsumedPct = calendarConsumedPct != null
    ? Math.max(hoursConsumedPct, calendarConsumedPct)
    : hoursConsumedPct;

  let status: CalculatedItemLife['status'];
  if (isRemoved) {
    if (currentStatus === 'FAILED') status = 'FAILED';
    else if (currentStatus === 'REPLACED') status = 'REPLACED';
    else status = 'REMOVED';
  } else if (governingConsumedPct >= 100) {
    status = 'OVERDUE';
  } else if (governingConsumedPct >= 98) {
    status = 'DUE_NOW';
  } else if (governingConsumedPct >= warningThresholdPct) {
    status = 'DUE_SOON';
  } else {
    status = 'NORMAL';
  }

  const isDue = status === 'DUE_SOON' || status === 'DUE_NOW' || status === 'OVERDUE';
  const isOverdue = status === 'OVERDUE';

  return {
    hoursUsed,
    remainingHours,
    hoursConsumedPct,
    calendarDaysUsed,
    calendarConsumedPct,
    governingConsumedPct,
    nextReplacementMeter,
    status,
    isDue,
    isOverdue,
  };
}

/**
 * Automatic premature failure classification logic.
 */
export function classifyFailure(
  actualLifeHours: number,
  expectedLifeHours: number,
  earlyFailureThresholdPct = 80
): FailureClassification {
  if (expectedLifeHours <= 0) {
    throw new Error('Expected life hours must be greater than zero');
  }

  const lifeAchievedPct = Number(((actualLifeHours / expectedLifeHours) * 100).toFixed(2));
  const isPremature = lifeAchievedPct < earlyFailureThresholdPct;
  const prematureLossHours = Math.max(0, Number((expectedLifeHours - actualLifeHours).toFixed(2)));

  return {
    actualLifeHours,
    lifeAchievedPct,
    isPremature,
    prematureLossHours,
  };
}

function generateNo(prefix: string): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${dateStr}-${rand}`;
}

// ─────────────────────────────────────────────────────────────────────────
// Database Operations Service
// ─────────────────────────────────────────────────────────────────────────

export const VehicleLifeService = {
  /**
   * Submit a new meter reading for a vehicle.
   */
  async submitMeterReading(params: {
    vehicleId: string;
    meterReading: number;
    readingDatetime?: Date | string;
    isAdjustment?: boolean;
    adjustmentReason?: string;
    notes?: string;
    enteredBy?: string;
    verifiedBy?: string;
  }) {
    const {
      vehicleId,
      meterReading,
      readingDatetime = new Date(),
      isAdjustment = false,
      adjustmentReason,
      notes,
      enteredBy = 'Operator',
      verifiedBy,
    } = params;

    if (meterReading < 0) {
      throw new Error('Meter reading cannot be negative');
    }

    const vehicle = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
      include: {
        installations: {
          where: { status: 'IN_SERVICE' },
          include: { item: true },
        },
      },
    });

    if (!vehicle) {
      throw new Error(`Vehicle ${vehicleId} not found`);
    }

    const prevReading = vehicle.currentMeterReading;

    // Reject decreased reading unless authorized adjustment
    if (!isAdjustment && meterReading < prevReading) {
      throw new Error(
        `New meter reading (${meterReading}) cannot be lower than previous reading (${prevReading}) without an authorized meter adjustment/reset.`
      );
    }

    const hoursRun = isAdjustment ? 0 : Number((meterReading - prevReading).toFixed(2));

    return await prisma.$transaction(async (tx) => {
      // 1. Record hour log
      const log = await tx.vehicleHourLog.create({
        data: {
          vehicleId,
          readingDatetime: new Date(readingDatetime),
          meterReading,
          previousReading: prevReading,
          hoursRun,
          isAdjustment,
          adjustmentReason: isAdjustment ? adjustmentReason || 'Authorized meter reset/adjustment' : null,
          notes,
          enteredBy,
          verifiedBy,
          status: 'APPROVED',
        },
      });

      // 2. Update vehicle current meter
      await tx.vehicle.update({
        where: { id: vehicleId },
        data: { currentMeterReading: meterReading },
      });

      // 3. Evaluate active item installations and generate alerts if due soon or overdue
      const alertsCreated = [];
      for (const inst of vehicle.installations) {
        const life = calculateItemLife({
          installMeter: inst.installMeter,
          expectedLifeHours: inst.expectedLifeHoursSnapshot,
          currentMeter: meterReading,
          warningThresholdPct: inst.warningThresholdPct,
          installedAt: inst.installedAt,
          maxCalendarDays: inst.maxCalendarDaysSnapshot,
          asOfDate: new Date(readingDatetime),
        });

        if (life.isDue) {
          const alertType = life.isOverdue ? 'OVERDUE' : (life.status === 'DUE_NOW' ? 'DUE_NOW' : 'DUE_SOON');
          const severity = life.isOverdue ? 'HIGH' : (life.status === 'DUE_NOW' ? 'MEDIUM' : 'LOW');
          const message = `Item ${inst.item.itemCode} (${inst.item.name}) on vehicle ${vehicle.vehicleNumber} is ${life.status}. Life consumed: ${life.governingConsumedPct}%, Remaining: ${life.remainingHours} hrs.`;

          // Check if active alert already exists to prevent duplicate alert spam
          const existingAlert = await tx.maintenanceAlert.findFirst({
            where: {
              installationId: inst.id,
              alertType,
              status: 'ACTIVE',
            },
          });

          if (!existingAlert) {
            const newAlert = await tx.maintenanceAlert.create({
              data: {
                installationId: inst.id,
                vehicleId,
                alertType,
                severity,
                message,
                status: 'ACTIVE',
              },
            });
            alertsCreated.push(newAlert);
          }
        }
      }

      // Check for suspiciously large reading jump (> 100 hrs in one single entry)
      if (!isAdjustment && hoursRun > 100) {
        await tx.maintenanceAlert.create({
          data: {
            installationId: vehicle.installations[0]?.id || log.id,
            vehicleId,
            alertType: 'SUSPICIOUS_READING',
            severity: 'HIGH',
            message: `Implausible meter reading jump of ${hoursRun} hours recorded on vehicle ${vehicle.vehicleNumber}. Verification required.`,
            status: 'ACTIVE',
          },
        });
      }

      return {
        log,
        vehicleNumber: vehicle.vehicleNumber,
        previousMeter: prevReading,
        currentMeter: meterReading,
        hoursRun,
        activeInstallationsCount: vehicle.installations.length,
        alertsCreatedCount: alertsCreated.length,
      };
    });
  },

  /**
   * Create an item installation linked to a vehicle and optional inventory issue.
   */
  async createInstallation(params: {
    vehicleId: string;
    itemId: string;
    position?: string;
    serialNumber?: string;
    batchNumber?: string;
    installMeter?: number;
    installedAt?: Date | string;
    issueId?: string;
    notes?: string;
    expectedLifeHours?: number;
    warningThresholdPct?: number;
    earlyFailureThresholdPct?: number;
    maxCalendarDays?: number;
    actor?: string;
  }) {
    const {
      vehicleId,
      itemId,
      position,
      serialNumber,
      batchNumber,
      installedAt = new Date(),
      issueId,
      notes,
      expectedLifeHours: paramExpectedLife,
      warningThresholdPct: paramWarningPct,
      earlyFailureThresholdPct: paramEarlyFailurePct,
      maxCalendarDays: paramMaxDays,
      actor,
    } = params;

    const [vehicle, item] = await Promise.all([
      prisma.vehicle.findUnique({ where: { id: vehicleId } }),
      prisma.item.findUnique({ where: { id: itemId } }),
    ]);

    if (!vehicle) throw new Error(`Vehicle ${vehicleId} not found`);
    if (!item) throw new Error(`Item ${itemId} not found`);

    const installMeter = params.installMeter != null ? params.installMeter : vehicle.currentMeterReading;
    const expectedLife = paramExpectedLife && paramExpectedLife > 0
      ? paramExpectedLife
      : (item.expectedLifeHours && item.expectedLifeHours > 0 ? item.expectedLifeHours : 1000);
    const warningPct = paramWarningPct || item.warningThresholdPct || 80;
    const earlyFailurePct = paramEarlyFailurePct || item.earlyFailureThresholdPct || 80;
    const maxDays = paramMaxDays !== undefined ? paramMaxDays : (item.maxCalendarDays || null);

    const installationNo = generateNo('INST');

    return await prisma.itemInstallation.create({
      data: {
        installationNo,
        vehicleId,
        itemId,
        position,
        serialNumber,
        batchNumber,
        installedAt: new Date(installedAt),
        installMeter,
        expectedLifeHoursSnapshot: expectedLife,
        warningThresholdPct: warningPct,
        earlyFailureThresholdPct: earlyFailurePct,
        maxCalendarDaysSnapshot: maxDays,
        issueId,
        notes,
        actor,
        status: 'IN_SERVICE',
      },
      include: {
        item: true,
        vehicle: true,
      },
    });
  },

  /**
   * Register a failure event against an installed item.
   */
  async registerFailure(params: {
    installationId: string;
    failureMeter: number;
    failureDatetime?: Date | string;
    failureType: string;
    symptoms?: string;
    suspectedCause?: string;
    confirmedRootCause?: string;
    investigator?: string;
    actionTaken?: string;
    warrantyClaimStatus?: string;
    failureCost?: number;
    downtimeHours?: number;
    supplierFeedback?: string;
  }) {
    const {
      installationId,
      failureMeter,
      failureDatetime = new Date(),
      failureType,
      symptoms,
      suspectedCause,
      confirmedRootCause,
      investigator,
      actionTaken,
      warrantyClaimStatus = 'NOT_APPLICABLE',
      failureCost = 0,
      downtimeHours = 0,
      supplierFeedback,
    } = params;

    const inst = await prisma.itemInstallation.findUnique({
      where: { id: installationId },
      include: { item: true, vehicle: true },
    });

    if (!inst) throw new Error(`Installation ${installationId} not found`);
    if (failureMeter < inst.installMeter) {
      throw new Error(`Failure meter (${failureMeter}) cannot be less than installation meter (${inst.installMeter})`);
    }

    const actualLife = Number((failureMeter - inst.installMeter).toFixed(2));
    const classification = classifyFailure(
      actualLife,
      inst.expectedLifeHoursSnapshot,
      inst.earlyFailureThresholdPct
    );

    return await prisma.$transaction(async (tx) => {
      // 1. Record failure event
      const failureEvent = await tx.itemFailureEvent.create({
        data: {
          installationId,
          failureDatetime: new Date(failureDatetime),
          failureMeter,
          actualLifeHours: actualLife,
          lifeAchievedPct: classification.lifeAchievedPct,
          isPremature: classification.isPremature,
          prematureLossHours: classification.prematureLossHours,
          failureType,
          symptoms,
          suspectedCause,
          confirmedRootCause,
          investigationStatus: classification.isPremature ? 'PENDING' : 'CLOSED',
          investigator,
          investigatedAt: confirmedRootCause ? new Date() : null,
          actionTaken,
          warrantyClaimStatus,
          failureCost,
          downtimeHours,
          supplierFeedback,
        },
      });

      // 2. Mark installation status as FAILED
      await tx.itemInstallation.update({
        where: { id: installationId },
        data: {
          status: 'FAILED',
          removeMeter: failureMeter,
          removedAt: new Date(failureDatetime),
        },
      });

      // 3. Trigger PREMATURE_FAILURE alert if early failure
      if (classification.isPremature) {
        await tx.maintenanceAlert.create({
          data: {
            installationId,
            vehicleId: inst.vehicleId,
            alertType: 'PREMATURE_FAILURE',
            severity: 'CRITICAL',
            message: `Premature failure: ${inst.item.itemCode} on ${inst.vehicle.vehicleNumber} achieved only ${actualLife} hrs (${classification.lifeAchievedPct}% of ${inst.expectedLifeHoursSnapshot} hrs). Loss: ${classification.prematureLossHours} hrs.`,
            status: 'ACTIVE',
          },
        });
      }

      return {
        failureEvent,
        classification,
        installationNo: inst.installationNo,
        vehicleNumber: inst.vehicle.vehicleNumber,
        itemCode: inst.item.itemCode,
      };
    });
  },

  /**
   * Remove an installed item (e.g. routine decommission, transfer).
   */
  async removeInstallation(params: {
    installationId: string;
    removalMeter: number;
    removalDatetime?: Date | string;
    removalReason: string;
    remarks?: string;
    actor?: string;
  }) {
    const {
      installationId,
      removalMeter,
      removalDatetime = new Date(),
      removalReason,
      remarks,
      actor,
    } = params;

    const inst = await prisma.itemInstallation.findUnique({
      where: { id: installationId },
    });

    if (!inst) throw new Error(`Installation ${installationId} not found`);
    if (removalMeter < inst.installMeter) {
      throw new Error(`Removal meter (${removalMeter}) cannot be less than installation meter (${inst.installMeter})`);
    }

    const actualLife = Number((removalMeter - inst.installMeter).toFixed(2));

    return await prisma.$transaction(async (tx) => {
      const removalEvent = await tx.itemRemovalEvent.create({
        data: {
          installationId,
          removalDatetime: new Date(removalDatetime),
          removalMeter,
          removalReason,
          actualLifeHours: actualLife,
          remarks,
          actor,
        },
      });

      const updated = await tx.itemInstallation.update({
        where: { id: installationId },
        data: {
          status: 'REMOVED',
          removeMeter: removalMeter,
          removedAt: new Date(removalDatetime),
        },
      });

      return { removalEvent, installation: updated, actualLifeHours: actualLife };
    });
  },

  /**
   * Replace an installed item with a new installation (preserves full history).
   */
  async replaceInstallation(params: {
    installationId: string;
    replacementMeter: number;
    replacementDatetime?: Date | string;
    newItemId?: string;
    newSerialNumber?: string;
    newBatchNumber?: string;
    position?: string;
    remarks?: string;
    actor?: string;
  }) {
    const {
      installationId,
      replacementMeter,
      replacementDatetime = new Date(),
      newItemId,
      newSerialNumber,
      newBatchNumber,
      position,
      remarks,
      actor,
    } = params;

    const oldInst = await prisma.itemInstallation.findUnique({
      where: { id: installationId },
      include: { item: true, vehicle: true },
    });

    if (!oldInst) throw new Error(`Installation ${installationId} not found`);
    if (replacementMeter < oldInst.installMeter) {
      throw new Error(`Replacement meter (${replacementMeter}) cannot be less than installation meter (${oldInst.installMeter})`);
    }

    const actualLife = Number((replacementMeter - oldInst.installMeter).toFixed(2));
    const targetItemId = newItemId || oldInst.itemId;
    const targetItem = targetItemId === oldInst.itemId
      ? oldInst.item
      : await prisma.item.findUnique({ where: { id: targetItemId } });

    if (!targetItem) throw new Error(`New Item ${targetItemId} not found`);

    const newInstallationNo = generateNo('INST');

    return await prisma.$transaction(async (tx) => {
      // 1. Create the new installation record
      const newInst = await tx.itemInstallation.create({
        data: {
          installationNo: newInstallationNo,
          vehicleId: oldInst.vehicleId,
          itemId: targetItemId,
          position: position || oldInst.position,
          serialNumber: newSerialNumber,
          batchNumber: newBatchNumber,
          installedAt: new Date(replacementDatetime),
          installMeter: replacementMeter,
          expectedLifeHoursSnapshot: targetItem.expectedLifeHours || oldInst.expectedLifeHoursSnapshot,
          warningThresholdPct: targetItem.warningThresholdPct || oldInst.warningThresholdPct,
          earlyFailureThresholdPct: targetItem.earlyFailureThresholdPct || oldInst.earlyFailureThresholdPct,
          maxCalendarDaysSnapshot: targetItem.maxCalendarDays || oldInst.maxCalendarDaysSnapshot,
          status: 'IN_SERVICE',
          notes: remarks ? `Replaced ${oldInst.installationNo}: ${remarks}` : `Replaced ${oldInst.installationNo}`,
          actor,
        },
      });

      // 2. Record removal event for the old item, linking the new installation id
      const removalEvent = await tx.itemRemovalEvent.create({
        data: {
          installationId: oldInst.id,
          removalDatetime: new Date(replacementDatetime),
          removalMeter: replacementMeter,
          removalReason: 'ROUTINE_REPLACEMENT',
          actualLifeHours: actualLife,
          replacementInstallationId: newInst.id,
          remarks: `Replaced by ${newInstallationNo}. ${remarks || ''}`,
          actor,
        },
      });

      // 3. Close the old installation record
      await tx.itemInstallation.update({
        where: { id: oldInst.id },
        data: {
          status: 'REPLACED',
          removeMeter: replacementMeter,
          removedAt: new Date(replacementDatetime),
        },
      });

      // 4. Resolve prior active alerts for this installation
      await tx.maintenanceAlert.updateMany({
        where: {
          installationId: oldInst.id,
          status: 'ACTIVE',
        },
        data: {
          status: 'RESOLVED',
          resolvedAt: new Date(replacementDatetime),
        },
      });

      return {
        previousInstallation: {
          id: oldInst.id,
          installationNo: oldInst.installationNo,
          actualLifeHours: actualLife,
        },
        newInstallation: newInst,
        removalEvent,
      };
    });
  },

  /**
   * Get all installed items on a vehicle with real-time calculated life metrics.
   */
  async getVehicleInstalledItems(vehicleId: string) {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
      include: {
        site: true,
        installations: {
          include: {
            item: true,
            failureEvents: { orderBy: { failureDatetime: 'desc' }, take: 1 },
            removalEvents: { orderBy: { removalDatetime: 'desc' }, take: 1 },
          },
          orderBy: { installedAt: 'desc' },
        },
      },
    });

    if (!vehicle) throw new Error(`Vehicle ${vehicleId} not found`);

    const items = vehicle.installations.map((inst) => {
      const isRemoved = inst.status !== 'IN_SERVICE';
      const life = calculateItemLife({
        installMeter: inst.installMeter,
        expectedLifeHours: inst.expectedLifeHoursSnapshot,
        currentMeter: vehicle.currentMeterReading,
        warningThresholdPct: inst.warningThresholdPct,
        installedAt: inst.installedAt,
        maxCalendarDays: inst.maxCalendarDaysSnapshot,
        isRemoved,
        removeMeter: inst.removeMeter,
        status: inst.status,
      });

      return {
        ...inst,
        calculatedLife: life,
        lastFailure: inst.failureEvents[0] || null,
        lastRemoval: inst.removalEvents[0] || null,
      };
    });

    return {
      vehicle,
      items,
      activeCount: items.filter((i) => i.status === 'IN_SERVICE').length,
    };
  },

  /**
   * Report: Premature failures with root causes and loss analysis.
   */
  async getPrematureFailuresReport(filters?: {
    siteId?: string;
    vehicleId?: string;
    itemId?: string;
    fromDate?: Date | string;
    toDate?: Date | string;
    investigationStatus?: string;
    confirmedRootCause?: string;
  }) {
    const where: any = { isPremature: true };

    if (filters?.investigationStatus) {
      where.investigationStatus = filters.investigationStatus;
    }
    if (filters?.confirmedRootCause) {
      where.confirmedRootCause = filters.confirmedRootCause;
    }
    if (filters?.fromDate || filters?.toDate) {
      where.failureDatetime = {};
      if (filters.fromDate) where.failureDatetime.gte = new Date(filters.fromDate);
      if (filters.toDate) where.failureDatetime.lte = new Date(filters.toDate);
    }

    const installationWhere: any = {};
    if (filters?.vehicleId) installationWhere.vehicleId = filters.vehicleId;
    if (filters?.itemId) installationWhere.itemId = filters.itemId;
    if (filters?.siteId) {
      installationWhere.vehicle = { siteId: filters.siteId };
    }
    if (Object.keys(installationWhere).length > 0) {
      where.installation = installationWhere;
    }

    const failures = await prisma.itemFailureEvent.findMany({
      where,
      include: {
        installation: {
          include: {
            item: true,
            vehicle: true,
          },
        },
      },
      orderBy: { failureDatetime: 'desc' },
    });

    const totalHoursLost = failures.reduce((sum, f) => sum + (f.prematureLossHours || 0), 0);
    const totalFailureCost = failures.reduce((sum, f) => sum + (f.failureCost || 0), 0);
    const totalDowntimeHours = failures.reduce((sum, f) => sum + (f.downtimeHours || 0), 0);

    const rootCausesSummary: Record<string, number> = {};
    const itemsSummary: Record<string, { count: number; name: string; lossHours: number }> = {};

    failures.forEach((f) => {
      const cause = f.confirmedRootCause || 'PENDING_INVESTIGATION';
      rootCausesSummary[cause] = (rootCausesSummary[cause] || 0) + 1;

      const code = f.installation.item.itemCode;
      if (!itemsSummary[code]) {
        itemsSummary[code] = { count: 0, name: f.installation.item.name, lossHours: 0 };
      }
      itemsSummary[code].count += 1;
      itemsSummary[code].lossHours += f.prematureLossHours || 0;
    });

    return {
      failures,
      summary: {
        totalPrematureFailures: failures.length,
        totalHoursLost: Number(totalHoursLost.toFixed(2)),
        totalFailureCost: Number(totalFailureCost.toFixed(2)),
        totalDowntimeHours: Number(totalDowntimeHours.toFixed(2)),
        rootCausesSummary,
        topFailingItems: Object.entries(itemsSummary).map(([itemCode, d]) => ({
          itemCode,
          ...d,
        })),
      },
    };
  },

  /**
   * Report: Item reliability comparison (actual vs standard life).
   */
  async getItemReliabilityReport(filters?: {
    siteId?: string;
    itemId?: string;
    itemGroupId?: string;
  }) {
    const where: any = {
      status: { in: ['REMOVED', 'REPLACED', 'FAILED'] },
      removeMeter: { not: null },
    };

    if (filters?.itemId) where.itemId = filters.itemId;
    if (filters?.siteId) where.vehicle = { siteId: filters.siteId };
    if (filters?.itemGroupId) where.item = { itemGroupId: filters.itemGroupId };

    const completedInstallations = await prisma.itemInstallation.findMany({
      where,
      include: {
        item: true,
        vehicle: true,
        failureEvents: true,
      },
    });

    const grouped: Record<
      string,
      {
        itemCode: string;
        itemName: string;
        expectedLifeHours: number;
        completedCount: number;
        totalActualLife: number;
        earlyFailuresCount: number;
        totalCost: number;
      }
    > = {};

    completedInstallations.forEach((inst) => {
      const code = inst.item.itemCode;
      if (!grouped[code]) {
        grouped[code] = {
          itemCode: code,
          itemName: inst.item.name,
          expectedLifeHours: inst.expectedLifeHoursSnapshot,
          completedCount: 0,
          totalActualLife: 0,
          earlyFailuresCount: 0,
          totalCost: 0,
        };
      }

      const actualLife = (inst.removeMeter || inst.installMeter) - inst.installMeter;
      grouped[code].completedCount += 1;
      grouped[code].totalActualLife += actualLife;

      const hasEarlyFailure = inst.failureEvents.some((fe) => fe.isPremature);
      if (hasEarlyFailure) {
        grouped[code].earlyFailuresCount += 1;
      }
    });

    const report = Object.values(grouped).map((row) => {
      const avgActualLife = row.completedCount > 0
        ? Number((row.totalActualLife / row.completedCount).toFixed(2))
        : 0;
      const lifeAchievementPct = row.expectedLifeHours > 0
        ? Number(((avgActualLife / row.expectedLifeHours) * 100).toFixed(2))
        : 0;
      const earlyFailureRatePct = row.completedCount > 0
        ? Number(((row.earlyFailuresCount / row.completedCount) * 100).toFixed(2))
        : 0;

      return {
        ...row,
        avgActualLife,
        lifeAchievementPct,
        earlyFailureRatePct,
        reliabilityStatus: earlyFailureRatePct > 20 ? 'POOR' : earlyFailureRatePct > 10 ? 'MODERATE' : 'GOOD',
      };
    });

    return {
      report,
      totalCompletedEvaluated: completedInstallations.length,
    };
  },

  /**
   * Overall dashboard metrics for Vehicle Item Life Monitoring.
   */
  async getDashboardMetrics(siteId?: string) {
    const vehicleWhere: any = { isDeleted: false };
    if (siteId && siteId !== 'ALL') vehicleWhere.siteId = siteId;

    const vehicles = await prisma.vehicle.findMany({
      where: vehicleWhere,
      include: {
        installations: {
          where: { status: 'IN_SERVICE' },
          include: { item: true },
        },
      },
    });

    let itemsInService = 0;
    let replacementDueSoon = 0;
    let lifeExpired = 0;
    let normalCount = 0;

    vehicles.forEach((v) => {
      v.installations.forEach((inst) => {
        itemsInService += 1;
        const life = calculateItemLife({
          installMeter: inst.installMeter,
          expectedLifeHours: inst.expectedLifeHoursSnapshot,
          currentMeter: v.currentMeterReading,
          warningThresholdPct: inst.warningThresholdPct,
          installedAt: inst.installedAt,
          maxCalendarDays: inst.maxCalendarDaysSnapshot,
        });

        if (life.status === 'OVERDUE') lifeExpired += 1;
        else if (life.status === 'DUE_SOON' || life.status === 'DUE_NOW') replacementDueSoon += 1;
        else normalCount += 1;
      });
    });

    const prematureFailures = await prisma.itemFailureEvent.count({
      where: {
        isPremature: true,
        ...(siteId && siteId !== 'ALL' ? { installation: { vehicle: { siteId } } } : {}),
      },
    });

    const pendingInvestigations = await prisma.itemFailureEvent.count({
      where: {
        isPremature: true,
        investigationStatus: { in: ['PENDING', 'IN_PROGRESS'] },
        ...(siteId && siteId !== 'ALL' ? { installation: { vehicle: { siteId } } } : {}),
      },
    });

    const totalEvaluated = normalCount + replacementDueSoon + lifeExpired + prematureFailures;
    const percentages = {
      normal: totalEvaluated > 0 ? Math.round((normalCount / totalEvaluated) * 100) : 0,
      dueSoon: totalEvaluated > 0 ? Math.round((replacementDueSoon / totalEvaluated) * 100) : 0,
      lifeExpired: totalEvaluated > 0 ? Math.round((lifeExpired / totalEvaluated) * 100) : 0,
      prematureFailure: totalEvaluated > 0 ? Math.round((prematureFailures / totalEvaluated) * 100) : 0,
    };

    return {
      vehiclesCount: vehicles.length,
      itemsInService,
      replacementDueSoon,
      prematureFailures,
      pendingInvestigations,
      lifeStatus: {
        normal: normalCount,
        dueSoon: replacementDueSoon,
        lifeExpired,
        prematureFailure: prematureFailures,
        percentages,
      },
    };
  },
};
