import './helpers/alias';
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateItemLife, classifyFailure } from '../src/lib/vehicle-life-service';

test('1. Item Life Calculation: Normal service status below warning threshold', () => {
  // Installed at 5,000h, expected: 1,000h, current meter: 5,500h (500h used, 50% consumed)
  const life = calculateItemLife({
    installMeter: 5000,
    expectedLifeHours: 1000,
    currentMeter: 5500,
    warningThresholdPct: 80,
    installedAt: new Date(),
  });

  assert.equal(life.hoursUsed, 500);
  assert.equal(life.remainingHours, 500);
  assert.equal(life.hoursConsumedPct, 50);
  assert.equal(life.nextReplacementMeter, 6000);
  assert.equal(life.status, 'NORMAL');
  assert.equal(life.isDue, false);
  assert.equal(life.isOverdue, false);
});

test('2. Item Life Calculation: Due Soon threshold triggered at 80% (Prompt exact example)', () => {
  // Installed at 5,000h, expected: 1,000h, current meter: 5,800h (800h used, 80% consumed)
  const life = calculateItemLife({
    installMeter: 5000,
    expectedLifeHours: 1000,
    currentMeter: 5800,
    warningThresholdPct: 80,
    installedAt: new Date(),
  });

  assert.equal(life.hoursUsed, 800);
  assert.equal(life.remainingHours, 200);
  assert.equal(life.hoursConsumedPct, 80);
  assert.equal(life.nextReplacementMeter, 6000);
  assert.equal(life.status, 'DUE_SOON');
  assert.equal(life.isDue, true);
  assert.equal(life.isOverdue, false);
});

test('3. Item Life Calculation: Overdue status when hours consumed reaches or exceeds 100%', () => {
  // Installed at 5,000h, expected: 1,000h, current meter: 6,050h (1,050h used, 105% consumed)
  const life = calculateItemLife({
    installMeter: 5000,
    expectedLifeHours: 1000,
    currentMeter: 6050,
    warningThresholdPct: 80,
    installedAt: new Date(),
  });

  assert.equal(life.hoursUsed, 1050);
  assert.equal(life.remainingHours, 0); // clamped at 0
  assert.equal(life.hoursConsumedPct, 105);
  assert.equal(life.status, 'OVERDUE');
  assert.equal(life.isDue, true);
  assert.equal(life.isOverdue, true);
});

test('4. Dual Condition: Running hours vs Calendar days (whichever occurs first)', () => {
  // Installed 100 days ago. maxCalendarDays = 100 (100% calendar expired), but only 100 running hours used out of 1000 (10%)
  const installDate = new Date();
  installDate.setDate(installDate.getDate() - 100);

  const life = calculateItemLife({
    installMeter: 1000,
    expectedLifeHours: 1000,
    currentMeter: 1100, // 100 hrs = 10%
    warningThresholdPct: 80,
    installedAt: installDate,
    maxCalendarDays: 100, // 100 days = 100%
  });

  assert.equal(life.hoursConsumedPct, 10);
  assert.ok(life.calendarConsumedPct !== null && life.calendarConsumedPct >= 100);
  assert.ok(life.governingConsumedPct >= 100);
  assert.equal(life.status, 'OVERDUE');
});

test('5. Dual Condition: Hours run triggers before calendar days', () => {
  // Installed 10 days ago (10% of 100 days), but running hours = 850h / 1000h (85%)
  const installDate = new Date();
  installDate.setDate(installDate.getDate() - 10);

  const life = calculateItemLife({
    installMeter: 1000,
    expectedLifeHours: 1000,
    currentMeter: 1850,
    warningThresholdPct: 80,
    installedAt: installDate,
    maxCalendarDays: 100,
  });

  assert.equal(life.hoursConsumedPct, 85);
  assert.ok(life.calendarConsumedPct !== null && life.calendarConsumedPct < 20);
  assert.equal(life.governingConsumedPct, 85);
  assert.equal(life.status, 'DUE_SOON');
});

test('6. Premature Failure: Failed at 350h out of 1,000h (Prompt exact example)', () => {
  // Actual life: 350h, expected: 1,000h -> 35% life achieved, 65% premature life loss
  const failure = classifyFailure(350, 1000, 80);

  assert.equal(failure.actualLifeHours, 350);
  assert.equal(failure.lifeAchievedPct, 35);
  assert.equal(failure.isPremature, true);
  assert.equal(failure.prematureLossHours, 650);
});

test('7. Normal Failure: Failed at 900h out of 1,000h (Above 80% threshold)', () => {
  const failure = classifyFailure(900, 1000, 80);

  assert.equal(failure.actualLifeHours, 900);
  assert.equal(failure.lifeAchievedPct, 90);
  assert.equal(failure.isPremature, false);
  assert.equal(failure.prematureLossHours, 100);
});

test('8. Edge Case: Failure exactly at 80% threshold is not premature', () => {
  const failure = classifyFailure(800, 1000, 80);

  assert.equal(failure.lifeAchievedPct, 80);
  assert.equal(failure.isPremature, false);
});

test('9. Removed item calculation uses removeMeter instead of current vehicle meter', () => {
  // Installed at 1,000h, removed at 1,400h. Vehicle is currently at 2,000h.
  const life = calculateItemLife({
    installMeter: 1000,
    expectedLifeHours: 1000,
    currentMeter: 2000,
    isRemoved: true,
    removeMeter: 1400,
    status: 'REMOVED',
    installedAt: new Date(),
  });

  assert.equal(life.hoursUsed, 400); // 1,400 - 1,000, NOT 2,000 - 1,000
  assert.equal(life.status, 'REMOVED');
});

test('10. Validation Guard: Expected life <= 0 throws error', () => {
  assert.throws(() => {
    calculateItemLife({
      installMeter: 1000,
      expectedLifeHours: 0,
      currentMeter: 1200,
      installedAt: new Date(),
    });
  }, /Expected life hours must be greater than zero/);
});
