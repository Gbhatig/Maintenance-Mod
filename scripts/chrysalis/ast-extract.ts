import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export interface AstSymbolInfo {
  name: string;
  kind: string;
  startLine: number;
  endLine: number;
  text: string;
}

/**
 * Parse a TypeScript/TSX file into a ts.SourceFile and locate named declarations
 * (FunctionDeclaration, VariableStatement, InterfaceDeclaration, TypeAliasDeclaration).
 */
export function inspectAstSymbols(filePath: string): AstSymbolInfo[] {
  const abs = path.resolve(filePath);
  const sourceText = fs.readFileSync(abs, 'utf8');
  const scriptKind = abs.endsWith('.tsx') || abs.endsWith('.jsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(abs, sourceText, ts.ScriptTarget.Latest, true, scriptKind);
  const symbols: AstSymbolInfo[] = [];

  const recordNode = (name: string, kind: string, node: ts.Node) => {
    const start = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    const end = sf.getLineAndCharacterOfPosition(node.getEnd());
    symbols.push({
      name,
      kind,
      startLine: start.line + 1,
      endLine: end.line + 1,
      text: sourceText.slice(node.getStart(sf), node.getEnd()),
    });
  };

  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name) {
      recordNode(node.name.text, 'FunctionDeclaration', node);
    } else if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          recordNode(decl.name.text, 'VariableStatement', node);
        }
      }
    } else if (ts.isInterfaceDeclaration(node)) {
      recordNode(node.name.text, 'InterfaceDeclaration', node);
    } else if (ts.isTypeAliasDeclaration(node)) {
      recordNode(node.name.text, 'TypeAliasDeclaration', node);
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return symbols;
}

/**
 * Extract the exact AST node text and line span for a symbol in a .ts/.tsx file.
 */
export function extractSymbolFromAst(filePath: string, symbolName: string): AstSymbolInfo | null {
  const all = inspectAstSymbols(filePath);
  return all.find((s) => s.name === symbolName) ?? null;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const inspectIdx = args.indexOf('--inspect');
  const symbolIdx = args.indexOf('--symbol');
  const targetFile = inspectIdx >= 0 ? args[inspectIdx + 1] : args[0];

  if (!targetFile) {
    console.error('Usage: ast-extract.ts --inspect <file> [--symbol <name>]');
    process.exit(1);
  }

  if (symbolIdx >= 0 && args[symbolIdx + 1]) {
    const found = extractSymbolFromAst(targetFile, args[symbolIdx + 1]);
    console.log(JSON.stringify(found, null, 2));
    if (!found) process.exit(1);
  } else {
    const summary = inspectAstSymbols(targetFile).map(({ name, kind, startLine, endLine }) => ({
      name,
      kind,
      startLine,
      endLine,
    }));
    console.log(JSON.stringify(summary, null, 2));
  }
}
