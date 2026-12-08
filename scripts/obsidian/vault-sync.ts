import fs from 'node:fs';
import path from 'node:path';

export type EpistemicStatus = 'DEFINITIVE_VERIFIED' | 'EPISTEMIC_BOUNDARY';

export interface VaultNoteMatch {
  notePath: string;
  title: string;
  wikilinks: string[];
  excerpt: string;
}

const VAULT_ROOT = path.resolve(process.cwd(), 'obsidian-vault');

/** Extract [[wikilinks]] from markdown text. */
export function extractWikilinks(markdown: string): string[] {
  const links = new Set<string>();
  const re = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown)) !== null) {
    links.add(m[1].trim());
  }
  return Array.from(links);
}

/** Query Obsidian Vault notes matching module names or paths before modifying code. */
export function queryVaultContext(moduleQueries: string[], vaultRoot = VAULT_ROOT): VaultNoteMatch[] {
  if (!fs.existsSync(vaultRoot)) return [];
  const results: VaultNoteMatch[] = [];
  const lowerQueries = moduleQueries.map((q) => q.toLowerCase());

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '.obsidian') walk(full);
        continue;
      }
      if (!entry.name.endsWith('.md')) continue;
      const content = fs.readFileSync(full, 'utf8');
      const rel = path.relative(vaultRoot, full).replace(/\\/g, '/');
      const haystack = `${rel}\n${content}`.toLowerCase();
      if (lowerQueries.length === 0 || lowerQueries.some((q) => haystack.includes(q))) {
        const heading = content.match(/^#\s+(.+)$/m)?.[1] || entry.name.replace(/\.md$/, '');
        results.push({
          notePath: rel,
          title: heading,
          wikilinks: extractWikilinks(content),
          excerpt: content.slice(0, 400),
        });
      }
    }
  };

  walk(vaultRoot);
  return results;
}

/** Append a timestamped verbatim turn entry into 00_Chat_Ledger/. */
export function appendChatTelemetry(params: {
  ledgerFile?: string;
  timestamp?: string;
  userPrompt: string;
  hydrogenResponse: string;
  touchedModules: string[];
  epistemicStatus: EpistemicStatus;
  vaultRoot?: string;
}): string {
  const vaultRoot = params.vaultRoot || VAULT_ROOT;
  const ledgerDir = path.join(vaultRoot, '00_Chat_Ledger');
  fs.mkdirSync(ledgerDir, { recursive: true });
  const datePart = (params.timestamp || new Date().toISOString()).slice(0, 10);
  const filePath = path.join(ledgerDir, params.ledgerFile || `${datePart}_chat-ledger.md`);

  const links = params.touchedModules.map((m) => `[[${m}]]`).join(' · ');
  const entry = [
    '',
    `## Turn @ ${params.timestamp || new Date().toISOString()}`,
    `- **Epistemic Status:** \`[${params.epistemicStatus}]\``,
    `- **Linked Modules:** ${links || '[[ERP_Master_Intent]]'}`,
    '',
    '### User Prompt',
    '```text',
    params.userPrompt.trim(),
    '```',
    '',
    '### Hydrogen Response Summary',
    params.hydrogenResponse.trim(),
    '',
    '---',
  ].join('\n');

  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, `# Chat Telemetry Ledger (${datePart})\n${entry}`, 'utf8');
  } else {
    fs.appendFileSync(filePath, entry, 'utf8');
  }

  return filePath;
}

/** Record an epistemic entry into 04_Epistemic_Boundaries/Epistemic_Ledger.md. */
export function appendEpistemicEntry(params: {
  id: string;
  status: EpistemicStatus;
  scope: string;
  evidence: string;
  linkedNotes: string[];
  vaultRoot?: string;
}): string {
  const vaultRoot = params.vaultRoot || VAULT_ROOT;
  const ledgerPath = path.join(vaultRoot, '04_Epistemic_Boundaries', 'Epistemic_Ledger.md');
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });

  const row = `| \`${params.id}\` | \`[${params.status}]\` | ${params.scope} | ${params.evidence} | ${params.linkedNotes.map((n) => `[[${n}]]`).join(', ')} | ${new Date().toISOString()} |\n`;

  if (!fs.existsSync(ledgerPath)) {
    const header = [
      '# Epistemic Boundaries Ledger',
      '',
      '| ID | Status | Scope | Deterministic Evidence / Open Boundary | Linked Notes | Timestamp |',
      '|---|---|---|---|---|---|',
      '',
    ].join('\n');
    fs.writeFileSync(ledgerPath, header + row, 'utf8');
  } else {
    fs.appendFileSync(ledgerPath, row, 'utf8');
  }

  return ledgerPath;
}
