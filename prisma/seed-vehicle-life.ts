import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedVehicleLifeData() {
  console.log('Seeding Vehicle Item Life Tracking sample data...');

  // 1. Ensure at least one site exists
  let site = await prisma.site.findFirst();
  if (!site) {
    site = await prisma.site.create({
      data: {
        code: 'SITE-01',
        name: 'Main Plant & Yard',
        city: 'Faridabad',
        state: 'Haryana',
        country: 'IN',
      },
    });
  }

  // 2. Ensure item group exists
  let group = await prisma.itemGroup.findFirst({ where: { code: 'SPARES' } });
  if (!group) {
    group = await prisma.itemGroup.create({
      data: {
        code: 'SPARES',
        name: 'Vehicle & Machine Spares',
        siteId: site.id,
      },
    });
  }

  // 3. Upsert Sample Items with Expected Life
  const sampleItems = [
    {
      itemCode: 'FILTER-HYD-001',
      name: 'Hydraulic Filter Cartridge',
      expectedLifeHours: 1000,
      warningThresholdPct: 80,
      earlyFailureThresholdPct: 80,
      maxCalendarDays: 180,
    },
    {
      itemCode: 'FILTER-ENG-002',
      name: 'Engine Oil Filter',
      expectedLifeHours: 500,
      warningThresholdPct: 80,
      earlyFailureThresholdPct: 80,
      maxCalendarDays: 90,
    },
    {
      itemCode: 'BRAKE-PAD-003',
      name: 'Heavy Duty Brake Pad Set',
      expectedLifeHours: 1500,
      warningThresholdPct: 80,
      earlyFailureThresholdPct: 80,
      maxCalendarDays: 365,
    },
    {
      itemCode: 'BEARING-WL-004',
      name: 'Wheel Hub Bearing Assembly',
      expectedLifeHours: 3000,
      warningThresholdPct: 80,
      earlyFailureThresholdPct: 80,
    },
    {
      itemCode: 'DRIVE-BELT-005',
      name: 'Heavy Duty Alternator Drive Belt',
      expectedLifeHours: 1200,
      warningThresholdPct: 80,
      earlyFailureThresholdPct: 80,
    },
  ];

  const itemsMap: Record<string, any> = {};
  for (const it of sampleItems) {
    const upserted = await prisma.item.upsert({
      where: { itemCode: it.itemCode },
      update: {
        expectedLifeHours: it.expectedLifeHours,
        warningThresholdPct: it.warningThresholdPct,
        earlyFailureThresholdPct: it.earlyFailureThresholdPct,
        maxCalendarDays: it.maxCalendarDays || null,
      },
      create: {
        itemCode: it.itemCode,
        name: it.name,
        itemGroupId: group.id,
        siteId: site.id,
        expectedLifeHours: it.expectedLifeHours,
        warningThresholdPct: it.warningThresholdPct,
        earlyFailureThresholdPct: it.earlyFailureThresholdPct,
        maxCalendarDays: it.maxCalendarDays || null,
        unit: 'Pcs',
        itemType: 'RAW_MATERIAL',
      },
    });
    itemsMap[it.itemCode] = upserted;
  }

  // 4. Upsert Sample Vehicles
  const sampleVehicles = [
    {
      vehicleNumber: 'V-101',
      name: 'Hydraulic Excavator 01',
      model: 'CAT 320D',
      type: 'EXCAVATOR',
      currentMeterReading: 5800,
      meterUnit: 'HOURS',
    },
    {
      vehicleNumber: 'V-102',
      name: 'Heavy Forklift 02',
      model: 'Toyota 8FBN',
      type: 'FORKLIFT',
      currentMeterReading: 2450,
      meterUnit: 'HOURS',
    },
    {
      vehicleNumber: 'V-103',
      name: 'Yard Dump Truck 03',
      model: 'Tata Prima 2830.K',
      type: 'TRUCK',
      currentMeterReading: 7120,
      meterUnit: 'HOURS',
    },
  ];

  const vehiclesMap: Record<string, any> = {};
  for (const v of sampleVehicles) {
    const upserted = await prisma.vehicle.upsert({
      where: { vehicleNumber: v.vehicleNumber },
      update: {
        currentMeterReading: v.currentMeterReading,
      },
      create: {
        vehicleNumber: v.vehicleNumber,
        name: v.name,
        model: v.model,
        type: v.type,
        siteId: site.id,
        currentMeterReading: v.currentMeterReading,
        meterUnit: v.meterUnit,
        status: 'ACTIVE',
      },
    });
    vehiclesMap[v.vehicleNumber] = upserted;
  }

  // 5. Sample Vehicle Hour Logs for V-101
  const v101 = vehiclesMap['V-101'];
  const existingLogsCount = await prisma.vehicleHourLog.count({ where: { vehicleId: v101.id } });
  if (existingLogsCount === 0) {
    const readings = [
      { reading: 5000, hoursRun: 0, daysAgo: 30 },
      { reading: 5010, hoursRun: 10, daysAgo: 29 },
      { reading: 5022, hoursRun: 12, daysAgo: 28 },
      { reading: 5037, hoursRun: 15, daysAgo: 27 },
      { reading: 5200, hoursRun: 163, daysAgo: 20 },
      { reading: 5450, hoursRun: 250, daysAgo: 12 },
      { reading: 5680, hoursRun: 230, daysAgo: 5 },
      { reading: 5800, hoursRun: 120, daysAgo: 1 },
    ];

    for (let i = 0; i < readings.length; i++) {
      const r = readings[i];
      const prev = i > 0 ? readings[i - 1].reading : (r.reading - r.hoursRun);
      const date = new Date();
      date.setDate(date.getDate() - r.daysAgo);

      await prisma.vehicleHourLog.create({
        data: {
          vehicleId: v101.id,
          readingDatetime: date,
          meterReading: r.reading,
          previousReading: prev,
          hoursRun: r.hoursRun,
          enteredBy: 'Ramesh (Operator)',
          status: 'APPROVED',
        },
      });
    }
  }

  // 6. Sample Installations
  // INST-1001: Hydraulic Filter on V-101 installed at 5,000h (expected: 1000h, used: 800h -> Due Soon at 80%)
  const inst1001Exists = await prisma.itemInstallation.findUnique({ where: { installationNo: 'INST-1001' } });
  if (!inst1001Exists) {
    const installDate = new Date();
    installDate.setDate(installDate.getDate() - 30);

    const inst1001 = await prisma.itemInstallation.create({
      data: {
        installationNo: 'INST-1001',
        vehicleId: v101.id,
        itemId: itemsMap['FILTER-HYD-001'].id,
        position: 'Main Hydraulic Pump Line',
        serialNumber: 'SN-HF-4587',
        batchNumber: 'BAT-2026-Q3',
        installedAt: installDate,
        installMeter: 5000,
        expectedLifeHoursSnapshot: 1000,
        warningThresholdPct: 80,
        earlyFailureThresholdPct: 80,
        status: 'IN_SERVICE',
        actor: 'Sunil (Maintenance)',
      },
    });

    // Alert for Due Soon
    await prisma.maintenanceAlert.create({
      data: {
        installationId: inst1001.id,
        vehicleId: v101.id,
        alertType: 'DUE_SOON',
        severity: 'MEDIUM',
        message: 'Hydraulic Filter on V-101 reached 800/1000 hrs (80% life consumed). Replacement due at 6000 hrs.',
        status: 'ACTIVE',
      },
    });
  }

  // INST-1002: Engine Filter on V-101 installed at 5,300h (expected: 500h, used: 500h -> Overdue / Due Now)
  const inst1002Exists = await prisma.itemInstallation.findUnique({ where: { installationNo: 'INST-1002' } });
  if (!inst1002Exists) {
    const installDate = new Date();
    installDate.setDate(installDate.getDate() - 18);

    const inst1002 = await prisma.itemInstallation.create({
      data: {
        installationNo: 'INST-1002',
        vehicleId: v101.id,
        itemId: itemsMap['FILTER-ENG-002'].id,
        position: 'Engine Oil Primary',
        serialNumber: 'SN-EOF-8891',
        batchNumber: 'BAT-2026-08',
        installedAt: installDate,
        installMeter: 5300,
        expectedLifeHoursSnapshot: 500,
        warningThresholdPct: 80,
        earlyFailureThresholdPct: 80,
        status: 'IN_SERVICE',
        actor: 'Sunil (Maintenance)',
      },
    });

    await prisma.maintenanceAlert.create({
      data: {
        installationId: inst1002.id,
        vehicleId: v101.id,
        alertType: 'OVERDUE',
        severity: 'HIGH',
        message: 'Engine Oil Filter on V-101 reached 500/500 hrs (100% life expired). Replacement required immediately.',
        status: 'ACTIVE',
      },
    });
  }

  // INST-1003: Premature Failure Historical Sample
  // Hydraulic filter installed at 4,600h, failed at 4,950h (achieved only 350h -> 35% achieved, 650h loss!)
  const inst1000Exists = await prisma.itemInstallation.findUnique({ where: { installationNo: 'INST-1000' } });
  if (!inst1000Exists) {
    const installDate = new Date();
    installDate.setDate(installDate.getDate() - 60);
    const failDate = new Date();
    failDate.setDate(failDate.getDate() - 31);

    const inst1000 = await prisma.itemInstallation.create({
      data: {
        installationNo: 'INST-1000',
        vehicleId: v101.id,
        itemId: itemsMap['FILTER-HYD-001'].id,
        position: 'Main Hydraulic Pump Line',
        serialNumber: 'SN-HF-3990',
        batchNumber: 'BAT-2026-Q2',
        installedAt: installDate,
        installMeter: 4600,
        removeMeter: 4950,
        removedAt: failDate,
        expectedLifeHoursSnapshot: 1000,
        warningThresholdPct: 80,
        earlyFailureThresholdPct: 80,
        status: 'FAILED',
        actor: 'Sunil (Maintenance)',
      },
    });

    await prisma.itemFailureEvent.create({
      data: {
        installationId: inst1000.id,
        failureDatetime: failDate,
        failureMeter: 4950,
        actualLifeHours: 350,
        lifeAchievedPct: 35,
        isPremature: true,
        prematureLossHours: 650,
        failureType: 'CONTAMINATION',
        symptoms: 'Pressure drop alarm triggered; hydraulic fluid milky and clogged filter pleats.',
        suspectedCause: 'Contaminated reservoir oil or particulate bypass',
        confirmedRootCause: 'CONTAMINATION',
        investigationStatus: 'CONFIRMED',
        investigator: 'Anil Sharma (Sr Engineer)',
        actionTaken: 'REPLACED',
        warrantyClaimStatus: 'CLAIMED',
        failureCost: 4500,
        downtimeHours: 4.5,
        supplierFeedback: 'Supplier verified particulate contamination from unsealed oil drum.',
      },
    });

    await prisma.maintenanceAlert.create({
      data: {
        installationId: inst1000.id,
        vehicleId: v101.id,
        alertType: 'PREMATURE_FAILURE',
        severity: 'CRITICAL',
        message: 'Premature Failure: Hydraulic Filter achieved only 350 hrs (35% of 1000 hrs). Loss: 650 hrs. Root cause: CONTAMINATION.',
        status: 'ACKNOWLEDGED',
        acknowledgedBy: 'Anil Sharma',
      },
    });
  }

  // INST-1004 on V-102 (Bearing, Normal)
  const v102 = vehiclesMap['V-102'];
  const inst1004Exists = await prisma.itemInstallation.findUnique({ where: { installationNo: 'INST-1004' } });
  if (!inst1004Exists) {
    await prisma.itemInstallation.create({
      data: {
        installationNo: 'INST-1004',
        vehicleId: v102.id,
        itemId: itemsMap['BEARING-WL-004'].id,
        position: 'Front Drive Wheel Left',
        serialNumber: 'SN-BRG-1022',
        batchNumber: 'BAT-2026-B1',
        installedAt: new Date(Date.now() - 45 * 86400000),
        installMeter: 1500,
        expectedLifeHoursSnapshot: 3000,
        warningThresholdPct: 80,
        earlyFailureThresholdPct: 80,
        status: 'IN_SERVICE',
        actor: 'Karan (Maintenance)',
      },
    });
  }

  console.log('Vehicle Item Life sample data successfully seeded!');
}

if (require.main === module) {
  seedVehicleLifeData()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
}
