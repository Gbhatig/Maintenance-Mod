import fs from 'node:fs';
import path from 'node:path';

export interface ScopedStitchSpec {
  targetFile: string;
  anchorPattern: string | RegExp;
  importAdditions?: string[];
  codeBlock: string;
  position: 'before' | 'after';
  idempotencyMarker?: string;
}

export interface StitchResult {
  targetFile: string;
  applied: boolean;
  skippedAlreadyPresent: boolean;
  diffPreview: string;
}

/**
 * Non-destructive scoped patch weaver.
 * Inserts imports and code blocks around a unique anchor without rewriting unrelated code.
 */
export function stitchScopedPatch(spec: ScopedStitchSpec): StitchResult {
  const absPath = path.resolve(process.cwd(), spec.targetFile);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Target file not found: ${spec.targetFile}`);
  }

  let content = fs.readFileSync(absPath, 'utf8');

  if (spec.idempotencyMarker && content.includes(spec.idempotencyMarker)) {
    return {
      targetFile: spec.targetFile,
      applied: false,
      skippedAlreadyPresent: true,
      diffPreview: `Skipped: marker "${spec.idempotencyMarker}" already present.`,
    };
  }

  // Insert missing imports after the last import statement
  if (spec.importAdditions && spec.importAdditions.length > 0) {
    const missingImports = spec.importAdditions.filter((imp) => !content.includes(imp.trim()));
    if (missingImports.length > 0) {
      const importRegex = /^import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm;
      let lastMatchEnd = -1;
      let m: RegExpExecArray | null;
      while ((m = importRegex.exec(content)) !== null) {
        lastMatchEnd = m.index + m[0].length;
      }
      if (lastMatchEnd !== -1) {
        content =
          content.slice(0, lastMatchEnd) +
          '\n' +
          missingImports.join('\n') +
          content.slice(lastMatchEnd);
      } else {
        content = missingImports.join('\n') + '\n' + content;
      }
    }
  }

  // Locate unique anchor
  const anchorRegex =
    typeof spec.anchorPattern === 'string'
      ? new RegExp(spec.anchorPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')
      : new RegExp(
          spec.anchorPattern.source,
          spec.anchorPattern.flags.includes('g')
            ? spec.anchorPattern.flags
            : `${spec.anchorPattern.flags}g`
        );

  const matches = Array.from(content.matchAll(anchorRegex));
  if (matches.length === 0) {
    throw new Error(`Anchor not found in ${spec.targetFile}`);
  }
  if (matches.length > 1) {
    throw new Error(
      `Ambiguous anchor in ${spec.targetFile}: matched ${matches.length} locations (must be unique).`
    );
  }

  const match = matches[0];
  const idx = match.index!;
  const insertAt = spec.position === 'before' ? idx : idx + match[0].length;
  const updated =
    content.slice(0, insertAt) +
    (spec.position === 'after' ? '\n' : '') +
    spec.codeBlock +
    (spec.position === 'before' ? '\n' : '') +
    content.slice(insertAt);

  fs.writeFileSync(absPath, updated, 'utf8');

  return {
    targetFile: spec.targetFile,
    applied: true,
    skippedAlreadyPresent: false,
    diffPreview: `Stitched ${spec.codeBlock.split('\n').length} line(s) ${spec.position} anchor in ${spec.targetFile}`,
  };
}
