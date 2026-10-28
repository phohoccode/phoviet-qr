import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const files = [];
function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.tsx?$/.test(entry.name)) files.push(path);
  }
}
walk(join(root, 'src'));
const configPath = ts.findConfigFile(root, ts.sys.fileExists, 'tsconfig.json');
const config = ts.readConfigFile(configPath, ts.sys.readFile);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, root).options;
const records = [];
const knownFiles = new Set(files);
const graph = new Map();
const clientEntries = [];
const serverOnly = new Set();
const serverActions = new Set();
for (const file of files.sort()) {
  const source = readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const directives = ast.statements.filter(ts.isExpressionStatement)
    .filter(node => ts.isStringLiteral(node.expression)).map(node => node.expression.text);
  if (directives.includes('use client')) clientEntries.push(file);
  if (directives.includes('use server')) serverActions.add(file);
  if (/import\s+['"]server-only['"]/.test(source)) serverOnly.add(file);
  const record = {
    path: relative(root, file).replaceAll('\\', '/'),
    lines: source.split(/\r?\n/).length,
    stateCalls: 0, effects: 0, asyncFunctions: 0, branches: 0,
    ioCalls: [], adapterCalls: [], unsafeAssertions: [], imports: [],
  };
  const edges = [];
  const adapters = new Set();
  const addEdge = specifier => {
    const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
    if (target && knownFiles.has(resolve(target))) edges.push(resolve(target));
  };
  for (const node of ast.statements) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) &&
        /features\/.+(?:api-client|daily-revenue-client)/.test(node.moduleSpecifier.text) &&
        node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
      for (const binding of node.importClause.namedBindings.elements) adapters.add(binding.name.text);
    }
  }
  function visit(node) {
    const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(ast);
      if (/^(?:React\.)?useState$/.test(callee)) record.stateCalls += 1;
      if (/^(?:React\.)?use(?:Layout)?Effect$/.test(callee)) record.effects += 1;
      if (/(?:^fetch$|^menuRequest$|supabase|\.rpc$|\.from$|\.subscribe$|setInterval$)/i.test(callee) && callee !== 'Array.from') {
        record.ioCalls.push({ line, callee });
      }
      if (adapters.has(callee)) record.adapterCalls.push({ line, callee });
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])) addEdge(node.arguments[0].text);
    }
    if (ts.isFunctionLike(node) && node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword)) record.asyncFunctions += 1;
    if (ts.isIfStatement(node) || ts.isConditionalExpression(node) || ts.isCaseClause(node) ||
        (ts.isBinaryExpression(node) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind))) record.branches += 1;
    if (ts.isAsExpression(node) && (node.type.kind === ts.SyntaxKind.AnyKeyword ||
        (ts.isAsExpression(node.expression) && node.expression.type.kind === ts.SyntaxKind.UnknownKeyword))) record.unsafeAssertions.push(line);
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      const typeOnly = Boolean(node.importClause?.isTypeOnly ||
        (!node.importClause?.name && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) &&
          node.importClause.namedBindings.elements.every(element => element.isTypeOnly)));
      record.imports.push({ specifier, typeOnly });
      if (!typeOnly) addEdge(specifier);
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && !node.isTypeOnly &&
        !(node.exportClause && ts.isNamedExports(node.exportClause) && node.exportClause.elements.every(element => element.isTypeOnly))) addEdge(node.moduleSpecifier.text);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  graph.set(file, edges);
  records.push(record);
}
const cycles = [];
const visited = new Set();
const active = new Set();
const stack = [];
function checkCycles(file) {
  if (active.has(file)) {
    cycles.push([...stack.slice(stack.indexOf(file)), file].map(path => relative(root, path).replaceAll('\\', '/')));
    return;
  }
  if (visited.has(file)) return;
  visited.add(file); active.add(file); stack.push(file);
  for (const target of graph.get(file) ?? []) checkCycles(target);
  stack.pop(); active.delete(file);
}
for (const file of files) checkCycles(file);
const clientServerLeaks = [];
for (const entry of clientEntries) {
  const seen = new Set();
  function checkBoundary(file, path) {
    if (seen.has(file) || serverActions.has(file)) return;
    seen.add(file);
    if (serverOnly.has(file)) {
      clientServerLeaks.push([...path, file].map(item => relative(root, item).replaceAll('\\', '/')));
      return;
    }
    for (const target of graph.get(file) ?? []) checkBoundary(target, [...path, file]);
  }
  checkBoundary(entry, []);
}
const output = join(root, 'docs/reports/evidence/CLEAN_ARCH_B01_SOURCE_INVENTORY.json');
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({
  generatedAt: new Date().toISOString(),
  methodology: 'TypeScript AST. Branches count if/ternary/case/logical/nullish nodes, not cyclomatic complexity. Runtime graph includes static imports/re-exports and literal dynamic imports; excludes explicit type-only imports/exports and external dependencies. Client graph stops at use-server action boundaries. Adapter-call and unsafe-assertion lists are heuristics, not a whole-program proof.',
  total: records.length,
  tsx: records.filter(record => record.path.endsWith('.tsx')).length,
  ts: records.filter(record => record.path.endsWith('.ts')).length,
  runtimeImportCycles: cycles,
  clientServerLeaks,
  files: records,
}, null, 2) + '\n');
console.log(JSON.stringify({ total: records.length, runtimeImportCycles: cycles, clientServerLeaks, output: relative(root, output) }));
