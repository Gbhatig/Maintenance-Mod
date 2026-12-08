import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { runDifferentialJanitor, type JanitorReport } from './janitor';

export interface GateStatus {
  status: 'PASS' | 'FAIL';
  exitCode: number;
  durationMs: number;
  summary: string;
}

export interface GateReceipt {
  timestamp: string;
  candidateDigest: string;
  passed: boolean;
  janitor: JanitorReport;
  gates: {
    prisma_validate: GateStatus;
    typecheck: GateStatus;
    unit_tests: GateStatus;
    janitor: GateStatus;
    governance_verify: GateStatus;
  };
}

/** Compute deterministic SHA-256 over all files inside the given scope paths. */
export function computeScopeDigest(scopePaths: string[], rootDir = process.cwd()): string {
  const files: string[] = [];

  const collect = (p: string) => {
    const abs = path.resolve(rootDir, p);
    if (!fs.existsSync(abs)) return;
    const stat = fs.statSync(abs);
    if (stat.isFile()) {
      files.push(abs);
    } else if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.next') continue;
        collect(path.join(abs, entry.name));
      }
    }
  };

  for (const sp of scopePaths) collect(sp);
  files.sort();

  const hash = crypto.createHash('sha256');
  for (const f of files) {
    const rel = path.relative(rootDir, f).replace(/\\/g, '/');
    hash.update(`${rel}\n`);
    hash.update(fs.readFileSync(f));
    hash.update('\n');
  }
  return hash.digest('hex');
}

function runCmdGate(cmd: string): GateStatus {
  const start = Date.now();
  try {
    const out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const lastLines = out.trim().split(/\r?\n/).slice(-3).join(' | ');
    return {
      status: 'PASS',
      exitCode: 0,
      durationMs: Date.now() - start,
      summary: lastLines || 'OK',
    };
  } catch (err: any) {
    return {
      status: 'FAIL',
      exitCode: typeof err?.status === 'number' ? err.status : 1,
      durationMs: Date.now() - start,
      summary: (err?.stderr || err?.stdout || err?.message || 'Failed').toString().slice(0, 400),
    };
  }
}

export async function runRegressionGates(scopePaths: string[]): Promise<GateReceipt> {
  const candidateDigest = computeScopeDigest(scopePaths);
  const prisma_validate = runCmdGate('npx prisma validate');
  const typecheck = runCmdGate('npx tsc --noEmit');
  const unit_tests = runCmdGate('npm test');
  const governance_verify = runCmdGate(
    'node governance/tools/verify-package.mjs --validate-state governance/PROJECT_STATE.yaml'
  );

  const janStart = Date.now();
  const janitor = await runDifferentialJanitor();
  const janitorGate: GateStatus = {
    status: janitor.passed ? 'PASS' : 'FAIL',
    exitCode: janitor.passed ? 0 : 1,
    durationMs: Date.now() - janStart,
    summary: `errors=${janitor.errorCount}, warns=${janitor.warnCount}`,
  };

  const gates = {
    prisma_validate,
    typecheck,
    unit_tests,
    janitor: janitorGate,
    governance_verify,
  };

  const passed = Object.values(gates).every((g) => g.status === 'PASS');

  return {
    timestamp: new Date().toISOString(),
    candidateDigest,
    passed,
    janitor,
    gates,
  };
}

if (require.main === module) {
  const defaultScope = [
    'prisma/schema.prisma',
    'src/lib/stock-service.ts',
    'src/lib/reservation-service.ts',
    'src/lib/reorder-service.ts',
    'src/lib/vendor-csv.ts',
    'src/lib/vendor-excel.ts',
    'src/lib/auth.ts',
    'src/middleware.ts',
    'src/app/api/v1/stock/',
    'src/app/api/v1/vendors/',
    'tests/',
  ];
  runRegressionGates(defaultScope).then((receipt) => {
    console.log(JSON.stringify(receipt, null, 2));
    if (!receipt.passed) process.exit(1);
  });
}
