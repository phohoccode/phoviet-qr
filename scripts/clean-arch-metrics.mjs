import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import ts from 'typescript';

// The initial worktree included FIX01/FIX02 work. Its captured line baseline
// is distinct from HEAD, whose AST can still be reproduced without checkout.
const recordedLines = {
  'src/components/owner/tables/TableManagementView.tsx': 1669,
  'src/components/owner/tables/TableBillSettlementSheet.tsx': 1507,
  'src/components/owner/menu/OwnerMenuItemForm.tsx': 1324,
  'src/components/customer/CustomerQRContainer.tsx': 886,
  'src/components/customer/cart/PreCheckoutReview.tsx': 962,
  'src/components/owner/menu/OwnerMenuView.tsx': 1022,
  'src/components/owner/orders/OwnerOrdersView.tsx': 813,
  'src/components/owner/reports/DailyRevenueReportView.tsx': 449,
  'src/components/owner/TableSessionDialog.tsx': 841,
  'src/components/owner/tables/TableQrModal.tsx': 539,
  'src/components/owner/settings/StoreAdmissionControlCard.tsx': 647,
  'src/components/owner/settings/TableOrderingModeCard.tsx': 625,
  'src/components/owner/settings/TakeawayQrCard.tsx': 590,
  'src/components/customer/payment/TakeawayPaymentView.tsx': 440,
  'src/components/customer/payment/PaymentQrPanel.tsx': 335,
  'src/components/owner/OwnerShell.tsx': 420,
  'src/components/owner/menu/OwnerCategoryDialog.tsx': 296,
  'src/components/owner/tables/AddEditTableDialog.tsx': 355,
  'src/components/owner/orders/TakeawayPickupVerificationDialog.tsx': 406,
};
const inventory = JSON.parse(readFileSync('docs/reports/evidence/CLEAN_ARCH_B01_SOURCE_INVENTORY.json', 'utf8'));
const measure = (path, source) => {
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const result = { lines: source.split(/\r?\n/).length, stateCalls: 0, effects: 0, asyncFunctions: 0, branches: 0 };
  const text = [], attributes = [];
  function visit(node) {
    if (ts.isJsxText(node) && node.text.trim()) text.push(node.text.trim().replace(/\s+/g, ' '));
    if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) attributes.push([node.name.getText(ast), node.initializer.text]);
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(ast);
      if (/^(?:React\.)?useState$/.test(callee)) result.stateCalls++;
      if (/^(?:React\.)?use(?:Layout)?Effect$/.test(callee)) result.effects++;
    }
    if (ts.isFunctionLike(node) && node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword)) result.asyncFunctions++;
    if (ts.isIfStatement(node) || ts.isConditionalExpression(node) || ts.isCaseClause(node) ||
        (ts.isBinaryExpression(node) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind))) result.branches++;
    ts.forEachChild(node, visit);
  }
  visit(ast);
  result.staticJsxTextHash = createHash('sha256').update(JSON.stringify(text)).digest('hex');
  result.staticJsxAttributeHash = createHash('sha256').update(JSON.stringify(attributes)).digest('hex');
  return result;
};
const files = Object.entries(recordedLines).map(([path, recordedWorktreeLines]) => ({
  path, recordedWorktreeLines,
  gitHead: measure(path, execFileSync('git', ['show', `HEAD:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })),
  current: measure(path, readFileSync(path, 'utf8')),
}));
const result = {
  generatedAt: new Date().toISOString(),
  head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  methodology: 'Recorded pre-B01 worktree line counts; reproducible git-HEAD AST comparator and current AST. HEAD excludes uncommitted FIX01/FIX02; never present HEAD as the exact pre-B01 worktree. Branches are a syntax heuristic, not cyclomatic complexity. Static JSX hashes include normalized nonempty JSX text and ordered string-literal attributes only, not expressions or rendered screenshots. Initial regex hook counts were withdrawn because they omitted generic calls.',
  initialWorktree: { total: 240, tsx: 83, ts: 157 },
  currentInventory: { total: inventory.total, tsx: inventory.tsx, ts: inventory.ts },
  files,
};
const output = 'docs/reports/evidence/CLEAN_ARCH_B01_METRICS.json';
writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ output, current: result.currentInventory, components: files.length }));
