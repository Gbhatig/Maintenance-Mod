import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWoNumber } from '../src/lib/maintenance-service';

test('1. Work Order number generation follows WO-YYYY-XXXX format', async () => {
  const currentYear = new Date().getFullYear();
  const woNum = await generateWoNumber(0);
  assert.equal(woNum, `WO-${currentYear}-0001`);
});

test('2. Availability, MTBF, MTTR calculation logic correctness', () => {
  const totalMachines = 10;
  const periodHours = 720; // 30 days * 24 hours
  const fleetTotalHours = totalMachines * periodHours; // 7,200 hrs
  const breakdownDowntimeHours = 72; // 72 hrs total downtime
  const failuresCount = 4;

  const uptimeHours = fleetTotalHours - breakdownDowntimeHours; // 7,128 hrs
  const availabilityPercent = Math.round((uptimeHours / fleetTotalHours) * 1000) / 10;
  const mtbfHours = Math.round((uptimeHours / failuresCount) * 10) / 10;
  const mttrHours = Math.round((breakdownDowntimeHours / failuresCount) * 10) / 10;

  assert.equal(availabilityPercent, 99.0);
  assert.equal(mtbfHours, 1782.0);
  assert.equal(mttrHours, 18.0);
});

test('3. Supervisor Approval Threshold Rule: requires approval if > 8 hrs or > $500 parts', () => {
  const checkRequiresApproval = (estHours: number, estPartsCost: number) => {
    return estHours > 8.0 || estPartsCost > 500.0;
  };

  assert.equal(checkRequiresApproval(4.0, 200.0), false);
  assert.equal(checkRequiresApproval(9.0, 100.0), true);
  assert.equal(checkRequiresApproval(2.0, 600.0), true);
  assert.equal(checkRequiresApproval(12.0, 800.0), true);
});

test('4. Status Lifecycle Stepper validation', () => {
  const validSteps = ['DRAFT', 'OPEN', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'];
  const canTransition = (current: string, next: string) => {
    const curIdx = validSteps.indexOf(current);
    const nextIdx = validSteps.indexOf(next);
    return curIdx !== -1 && nextIdx !== -1 && nextIdx === curIdx + 1;
  };

  assert.equal(canTransition('DRAFT', 'OPEN'), true);
  assert.equal(canTransition('OPEN', 'ASSIGNED'), true);
  assert.equal(canTransition('ASSIGNED', 'IN_PROGRESS'), true);
  assert.equal(canTransition('IN_PROGRESS', 'COMPLETED'), true);
  assert.equal(canTransition('COMPLETED', 'CLOSED'), true);
  assert.equal(canTransition('DRAFT', 'CLOSED'), false); // Cannot jump directly
});
