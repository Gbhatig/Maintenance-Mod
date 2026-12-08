import fs from 'node:fs';
import path from 'node:path';

export interface JanitorViolation {
  ruleId:
    | 'PRISMA_INDEX'
    | 'PRISMA_MAP'
    | 'RAW_SQL'
    | 'STOCK_BYPASS'
    | 'DUPLICATE_PARSER'
    | 'RBAC_UNPROTECTED_MUTATION';
  file: string;
  line: number;
  message: string;
  severity: 'ERROR' | 'WARN';
}

export interface JanitorReport {
  passed: boolean;
  errorCount: number;
  warnCount: number;
  violations: JanitorViolation[];
}

const ALLOWED_STOCK_WRITERS = new Set([
  'src/lib/stock-service.ts',
  'src/lib/reservation-service.ts',
  'src/app/api/v1/live-inventory/route.ts',
  'src/app/api/v1/live-inventory/[id]/route.ts',
  'src/app/api/v1/system/format/route.ts',
]);

/** Audit prisma/schema.prisma against AGENTS.md §1 (tenant/FK indexing) and §2 (map: alignment). */
export function auditPrismaSchema(schemaPath: string): JanitorViolation[] {
  const violations: JanitorViolation[] = [];
  if (!fs.existsSync(schemaPath)) return violations;

  const lines = fs.readFileSync(schemaPath, 'utf8').split(/\r?\n/);
  const relFile = path.relative(process.cwd(), schemaPath).replace(/\\/g, '/');

  let currentModel: string | null = null;
  let modelStartLine = 0;
  let hasSiteId = false;
  let hasIsDeleted = false;
  let hasStatus = false;
  const fkColumns: Array<{ col: string; line: number }> = [];
  const indexedFirstCols = new Set<string>();
  const uniqueOrIdCols = new Set<string>();
  const compositeIndexPairs: string[] = [];

  const flushModel = () => {
    if (!currentModel) return;

    if (hasSiteId) {
      const hasCompoundSiteIndex =
        (hasIsDeleted && compositeIndexPairs.includes('siteId,isDeleted')) ||
        (hasStatus && compositeIndexPairs.includes('siteId,status')) ||
        (!hasIsDeleted && !hasStatus && indexedFirstCols.has('siteId'));
      if (!hasCompoundSiteIndex) {
        violations.push({
          ruleId: 'PRISMA_INDEX',
          file: relFile,
          line: modelStartLine,
          severity: 'WARN',
          message: `Model ${currentModel} has siteId without composite @@index([siteId, isDeleted]) or @@index([siteId, status]).`,
        });
      }
    }

    for (const fk of fkColumns) {
      if (!indexedFirstCols.has(fk.col) && !uniqueOrIdCols.has(fk.col)) {
        violations.push({
          ruleId: 'PRISMA_INDEX',
          file: relFile,
          line: fk.line,
          severity: 'WARN',
          message: `Model ${currentModel} foreign key "${fk.col}" lacks a leading B-tree @@index.`,
        });
      }
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    const lineNo = i + 1;

    const modelMatch = line.match(/^model\s+(\w+)\s*\{/);
    if (modelMatch) {
      currentModel = modelMatch[1];
      modelStartLine = lineNo;
      hasSiteId = false;
      hasIsDeleted = false;
      hasStatus = false;
      fkColumns.length = 0;
      indexedFirstCols.clear();
      uniqueOrIdCols.clear();
      compositeIndexPairs.length = 0;
      continue;
    }

    if (currentModel && line === '}') {
      flushModel();
      currentModel = null;
      continue;
    }

    if (!currentModel || line.startsWith('//')) continue;

    if (/^siteId\b/.test(line)) hasSiteId = true;
    if (/^isDeleted\b/.test(line)) hasIsDeleted = true;
    if (/^status\b/.test(line)) hasStatus = true;

    const fieldMatch = line.match(/^(\w+)\s+/);
    if (fieldMatch && (line.includes('@id') || line.includes('@unique'))) {
      uniqueOrIdCols.add(fieldMatch[1]);
    }

    const relMatch = line.match(/@relation\([^)]*fields:\s*\[([^\]]+)\]/);
    if (relMatch) {
      const firstFk = relMatch[1].split(',')[0].trim();
      if (firstFk) fkColumns.push({ col: firstFk, line: lineNo });
    }

    const idxMatch = line.match(/^@@index\(\[([^\]]+)\]([^)]*)\)/);
    if (idxMatch) {
      const cols = idxMatch[1].split(',').map((c) => c.trim());
      if (cols[0]) indexedFirstCols.add(cols[0]);
      if (cols.length >= 2) compositeIndexPairs.push(`${cols[0]},${cols[1]}`);
      if (!/map\s*:/.test(raw)) {
        violations.push({
          ruleId: 'PRISMA_MAP',
          file: relFile,
          line: lineNo,
          severity: 'WARN',
          message: `Model ${currentModel} @@index([${cols.join(', ')}]) is missing explicit map: constraint name.`,
        });
      }
    }

    const uniqMatch = line.match(/^@@unique\(\[([^\]]+)\]/);
    if (uniqMatch) {
      const cols = uniqMatch[1].split(',').map((c) => c.trim());
      if (cols[0]) uniqueOrIdCols.add(cols[0]);
    }
  }

  return violations;
}

/** Audit TypeScript/TSX source files for Chrysalis invariants. */
export function auditSourceFiles(filePaths: string[]): JanitorViolation[] {
  const violations: JanitorViolation[] = [];

  for (const filePath of filePaths) {
    if (!fs.existsSync(filePath)) continue;
    const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNo = i + 1;

      if (/\$(?:executeRawUnsafe|queryRawUnsafe)\b/.test(line)) {
        violations.push({
          ruleId: 'RAW_SQL',
          file: rel,
          line: lineNo,
          severity: 'WARN',
          message: 'Raw unsafe SQL execution detected; prefer typed Prisma operations.',
        });
      }

      if (
        !ALLOWED_STOCK_WRITERS.has(rel) &&
        /liveInventory\.(?:update|updateMany|create|upsert|delete|deleteMany)\s*\(/.test(line)
      ) {
        violations.push({
          ruleId: 'STOCK_BYPASS',
          file: rel,
          line: lineNo,
          severity: 'ERROR',
          message: 'Direct liveInventory mutation outside src/lib/stock-service.ts (must use postMovement()).',
        });
      }

      if (
        !rel.startsWith('src/lib/') &&
        /const\s+parseLine\s*=/.test(line)
      ) {
        violations.push({
          ruleId: 'DUPLICATE_PARSER',
          file: rel,
          line: lineNo,
          severity: 'WARN',
          message: 'Inline CSV parseLine() detected outside src/lib/; extract to a shared parser.',
        });
      }
    }

    // RBAC_UNPROTECTED_MUTATION: critical /api/v1/ mutation routes must enforce assertPermission or permissionContext
    if (
      /^src\/app\/api\/v1\/.*\/route\.ts$/.test(rel) &&
      !rel.startsWith('src/app/api/v1/auth/')
    ) {
      const fullText = lines.join('\n');
      const isThinProxy = /import\s+\{[^}]*as\s+handler[^}]*\}\s+from\s+['"]@\/app\/api\/v1\//.test(fullText);
      const mutMatch = fullText.match(/export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)\b/);
      const isCriticalMutation =
        /\bpostMovement\s*\(/.test(fullText) ||
        /\/(approve|consume|post|receive|returned|adjustments|transfers)\/route\.ts$/.test(rel);
      if (
        !isThinProxy &&
        mutMatch &&
        isCriticalMutation &&
        !/(assertPermission|assertRoutePermission|resolvePermissionContext|permissionContext)/.test(fullText)
      ) {
        const mutLine =
          lines.findIndex((l) => /export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)\b/.test(l)) + 1;
        violations.push({
          ruleId: 'RBAC_UNPROTECTED_MUTATION',
          file: rel,
          line: mutLine || 1,
          severity: 'ERROR',
          message: `Critical API ${mutMatch[1]} handler is missing assertPermission() or permissionContext guard.`,
        });
      }
    }
  }

  return violations;
}

export function collectSrcFiles(rootDir = path.resolve(process.cwd(), 'src')): string[] {
  const out: string[] = [];
  if (!fs.existsSync(rootDir)) return out;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(full);
    }
  };
  walk(rootDir);
  return out;
}

export async function runDifferentialJanitor(
  changedFiles?: string[],
  schemaPath = path.resolve(process.cwd(), 'prisma/schema.prisma')
): Promise<JanitorReport> {
  const targetFiles = changedFiles && changedFiles.length > 0 ? changedFiles : collectSrcFiles();
  const violations = [
    ...auditPrismaSchema(schemaPath),
    ...auditSourceFiles(targetFiles),
  ];
  const errorCount = violations.filter((v) => v.severity === 'ERROR').length;
  const warnCount = violations.filter((v) => v.severity === 'WARN').length;

  return {
    passed: errorCount === 0,
    errorCount,
    warnCount,
    violations,
  };
}

if (require.main === module) {
  runDifferentialJanitor().then((report) => {
    console.log(JSON.stringify(report, null, 2));
    if (!report.passed) process.exit(1);
  });
}
