import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const normalize = path => relative(root, path).replaceAll('\\', '/');
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}
const sourceFiles = walk(join(root, 'src')).filter(path => /\.[cm]?[jt]sx?$/.test(path));
const config = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, root).options;
const records = sourceFiles.map(file => {
  const source = readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const imports = [];
  const entrypoints = [];
  const calls = [];
  const browserRequests = [];
  const dynamicImports = [];
  const serverActions = source.startsWith('"use server"') || source.startsWith("'use server'");
  function visit(node) {
    const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      const resolved = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      imports.push({ specifier, target: resolved?.startsWith(root) && !resolved.includes('node_modules') ? normalize(resolved) : null });
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(ast);
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) dynamicImports.push({ line, target: node.arguments[0]?.getText(ast) });
      if (/^(?:React\.)?useEffect$|^(?:React\.)?useLayoutEffect$|(?:^|\.)(?:setInterval|setTimeout|addEventListener|channel|subscribe|refresh|revalidatePath|revalidateTag)$|^useAuthorizedSnapshot$/.test(callee)) {
        entrypoints.push({ line, callee, literalArgument: node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) ? node.arguments[0].text : null });
      }
      const arg = node.arguments[0];
      if (arg && /^(?:fetch|menuRequest)$/.test(callee)) {
        const pattern = ts.isStringLiteralLike(arg) ? arg.text : ts.isTemplateExpression(arg)
          ? arg.head.text + arg.templateSpans.map(span => '{param}' + span.literal.text).join('') : null;
        if (pattern?.startsWith('/api/')) {
          const methodArg = node.arguments[1];
          let method = callee === 'menuRequest' && methodArg && ts.isStringLiteralLike(methodArg) ? methodArg.text : 'GET';
          if (callee === 'fetch' && methodArg && ts.isObjectLiteralExpression(methodArg)) {
            const property = methodArg.properties.find(property => ts.isPropertyAssignment(property) && property.name?.getText(ast) === 'method');
            if (property) method = ts.isStringLiteralLike(property.initializer) ? property.initializer.text : 'DYNAMIC';
          }
          browserRequests.push({ line, callee, method, pattern, routePattern: pattern.split('?')[0], trigger: 'See enclosing function and inbound imports; AST alone cannot establish runtime trigger/count.' });
        }
      }
      if (/^fetch$|^menuRequest$|^paymentRpc$|\.rpc$|\.from$|^execute(?:Menu|Order|Qr|Pin)?$|^fetch[A-Z]|^getCustomer/.test(callee) && callee !== 'Array.from' && callee !== 'Buffer.from') {
        calls.push({ line, callee, arguments: node.arguments.map(arg => ts.isStringLiteralLike(arg) ? arg.text : arg.getText(ast).slice(0, 220)) });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return { path: normalize(file), sha256: createHash('sha256').update(source).digest('hex'), imports, entrypoints, calls, browserRequests, dynamicImports, serverActions };
});
const byPath = new Map(records.map(record => [record.path, record]));
function reachable(path, seen = new Set()) {
  if (seen.has(path)) return seen;
  seen.add(path);
  for (const item of byPath.get(path)?.imports ?? []) if (item.target) reachable(item.target, seen);
  return seen;
}
const routes = records.filter(record => /^src\/app\/api\/.+\/route\.ts$/.test(record.path)).map(record => {
  const source = readFileSync(join(root, record.path), 'utf8');
  const methods = [...new Set([...source.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)|export\s*\{\s*(GET|POST|PUT|PATCH|DELETE)\s*\}|export\s+(?:const|let)\s+(GET|POST|PUT|PATCH|DELETE)/g)].map(match => match[1] ?? match[2] ?? match[3]))];
  const dependencies = [...reachable(record.path)].filter(path => path.startsWith('src/server/'));
  const route = '/api/' + record.path.slice('src/app/api/'.length, -'/route.ts'.length);
  const canonical = value => value.replace(/\[[^\]]+\]|\{param\}/g, '{param}');
  const callers = records.flatMap(record => record.browserRequests.filter(request => canonical(request.routePattern) === canonical(route)).map(request => ({ file: record.path, ...request })));
  return {
    path: route, file: record.path, methods, callers,
    security: { owner: /requireApiOwner/.test(source), origin: /checkOrigin/.test(source), guest: /[Gg]uest|[Cc]ontext/.test(source), privateCacheHeaders: /apiSuccess|no-store|orderSuccess/.test(source) },
    dependencies, io: [record.path, ...dependencies].flatMap(path => (byPath.get(path)?.calls ?? []).map(call => ({ file: path, ...call }))),
    runtimeEvidence: 'Static graph. Dynamic action dispatch and SQL nested calls require catalog/runtime evidence; not an invocation count.',
    measuredBy: route === '/api/owner/settings/ordering' ? 'API_PERFORMANCE_P01_BENCHMARK.json' : null,
    unmeasured: ['Runtime journey request count unless linked separately', 'Per-route latency percentiles', 'Full nested SQL invocation count'],
  };
});
const sqlFiles = walk(join(root, 'supabase/migrations')).filter(path => path.endsWith('.sql')).sort();
const functions = new Map();
for (const file of sqlFiles) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z_0-9]+)\s*\(/gi)) {
    functions.set(match[1], { name: match[1], latestDeclaration: normalize(file), line: source.slice(0, match.index).split('\n').length });
  }
  for (const match of source.matchAll(/alter\s+function\s+public\.([a-z_0-9]+)\([^;]+?\)\s+rename\s+to\s+([a-z_0-9]+)/gi)) {
    functions.set(match[2], { name: match[2], renamedFrom: match[1], latestDeclaration: normalize(file), line: source.slice(0, match.index).split('\n').length });
  }
}
const output = {
  generatedAt: new Date().toISOString(), head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  methodology: 'TypeScript AST calls/imports and all migration function declarations. Includes sync exports and re-exports. Reachability is an over-approximation; type-only imports are included. Not a proof of runtime count, SQL nested cost or auth correctness. No environment credentials or runtime bodies read.',
  counts: { sourceFiles: records.length, apiRouteFiles: routes.length, methodRoutes: routes.reduce((n, route) => n + route.methods.length, 0), migrationFiles: sqlFiles.length, sqlFunctionNames: functions.size, entrypoints: records.reduce((n, record) => n + record.entrypoints.length, 0) },
  frontendRoutes: records.filter(record => /\/page\.tsx$/.test(record.path)).map(record => record.path),
  knownGaps: ['Static import reachability includes type-only dependencies, not a precise runtime call tree.', 'Dynamic constructed URLs and function-dispatch SQL are retained as gaps; route callers can be empty for jobs, webhooks, server-only and compatibility routes.', 'Effects/timers/listeners include presentation-only timers; no claim that each one issues HTTP.', 'No service worker/axios/useQuery/Next revalidation calls or Zalo Mini App runtime found by supplemental rg search; ordinary Zalo scanner text is not an integration.', 'Runtime requests for unchanged journeys are measured separately where available; missing metrics remain NOT MEASURED.'],
  routes, sqlFunctions: [...functions.values()], records,
};
const outputPath = join(root, 'docs/reports/evidence/API_PERFORMANCE_P01_INVENTORY.json');
mkdirSync(join(root, 'docs/reports/evidence'), { recursive: true });
writeFileSync(outputPath, JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify(output.counts));
