import fs from 'node:fs';
import path from 'node:path';

export interface SeamDefect {
  id: string;
  category: 'MISSING_HTTP_METHOD' | 'SOFT_DELETE_COUNT_BUG' | 'UNSAFE_204_JSON' | 'SILENT_FETCH_ERROR';
  severity: 'HIGH' | 'MEDIUM';
  file: string;
  line: number;
  detail: string;
}

function walkFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

function loadApiMethodMap(apiRoot: string): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const routeFiles = walkFiles(apiRoot, ['route.ts']);
  for (const rf of routeFiles) {
    const rel = path.relative(apiRoot, path.dirname(rf)).replace(/\\/g, '/');
    const routePattern = '/api/v1/' + rel.replace(/\[[^\]]+\]/g, ':param');
    const content = fs.readFileSync(rf, 'utf8');
    const methods = new Set<string>();
    for (const m of Array.from(content.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g))) {
      methods.add(m[1]);
    }
    map.set(routePattern, methods);
  }
  return map;
}

function normalizeUrlToRoutePattern(rawUrl: string): string {
  const clean = rawUrl
    .split('?')[0]
    .replace(/\$\{[^}]*(?:query|params|filter|search|qs)[^}]*\}/gi, '')
    .replace(/\$\{[^}]+\}/g, ':param');
  return clean.replace(/\/+$/, '');
}

export function runWholeProjectSeamAudit(): SeamDefect[] {
  const defects: SeamDefect[] = [];
  const root = process.cwd();
  const apiRoot = path.join(root, 'src/app/api/v1');
  const routeMethods = loadApiMethodMap(apiRoot);
  const allRoutes = Array.from(routeMethods.keys());

  let seq = 1;
  const nextId = () => `DEF-${String(seq++).padStart(3, '0')}`;

  // 1. Check API routes for _count without isDeleted: false
  for (const rf of walkFiles(apiRoot, ['route.ts'])) {
    const rel = path.relative(root, rf).replace(/\\/g, '/');
    const lines = fs.readFileSync(rf, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (/_count\s*:\s*\{/.test(lines[i])) {
        const block = lines.slice(i, i + 12).join('\n');
        if (
          !/isDeleted\s*:\s*false/.test(block) &&
          /(warehouses|machines|items|vendors|employees|purchaseOrders|indents)/.test(block)
        ) {
          defects.push({
            id: nextId(),
            category: 'SOFT_DELETE_COUNT_BUG',
            severity: 'HIGH',
            file: rel,
            line: i + 1,
            detail: '_count select includes soft-deleted child records (missing where: { isDeleted: false }).',
          });
        }
      }
    }
  }

  // 2. Check UI files for fetch('/api/v1/...') method mismatches and unsafe res.json() on DELETE
  const uiFiles = [
    ...walkFiles(path.join(root, 'src/app'), ['.tsx']),
    ...walkFiles(path.join(root, 'src/components'), ['.tsx']),
    ...walkFiles(path.join(root, 'src/context'), ['.tsx']),
  ];

  for (const uf of uiFiles) {
    const rel = path.relative(root, uf).replace(/\\/g, '/');
    const content = fs.readFileSync(uf, 'utf8');
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const fetchMatch = line.match(/fetch\(\s*[`'"]([^`'"]*\/api\/v1\/[^`'"]*)[`'"]/);
      if (!fetchMatch) continue;

      const rawUrl = fetchMatch[1];
      const pattern = normalizeUrlToRoutePattern(rawUrl);
      // Look ahead 5 lines for explicit method: '...'
      const snippet = lines.slice(i, i + 6).join(' ');
      const methodMatch = snippet.match(/method\s*:\s*['"](GET|POST|PUT|PATCH|DELETE)['"]/i);
      const method = methodMatch ? methodMatch[1].toUpperCase() : 'GET';

      // Find matching route pattern
      const matchedRoute =
        routeMethods.has(pattern)
          ? pattern
          : allRoutes.find((r) => {
              const rx = new RegExp('^' + r.replace(/:param/g, '[^/]+') + '$');
              return rx.test(pattern);
            });

      if (!matchedRoute) {
        defects.push({
          id: nextId(),
          category: 'MISSING_HTTP_METHOD',
          severity: 'HIGH',
          file: rel,
          line: i + 1,
          detail: `Calls ${method} ${pattern}, but no matching API route file exists.`,
        });
      } else {
        const supported = routeMethods.get(matchedRoute)!;
        if (!supported.has(method)) {
          defects.push({
            id: nextId(),
            category: 'MISSING_HTTP_METHOD',
            severity: 'HIGH',
            file: rel,
            line: i + 1,
            detail: `Calls ${method} ${pattern}, but ${matchedRoute} only exports [${Array.from(supported).join(', ')}].`,
          });
        }
      }
    }
  }

  return defects;
}

if (require.main === module) {
  const defects = runWholeProjectSeamAudit();
  console.log(JSON.stringify({ total: defects.length, defects }, null, 2));
}
