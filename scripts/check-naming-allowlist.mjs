#!/usr/bin/env node
/**
 * P0-11 naming allowlist (R0/R1-0, 2026-12-14; scope narrowed 2026-12-14).
 *
 * Freezes existing V1/V2/V3/V192 generation naming so refactors can only
 * decrease it. Counts are per generation (V1/V2/V3/V192), so V2 -> V3 is an
 * increase and fails.
 *
 * Scope (Owner decision 2026-12-14):
 *   - TypeScript/JavaScript/TSX/JSX identifiers, private identifiers, runtime
 *     and type-level template literal text, and string literals via the
 *     workspace TypeScript AST. Type-level wire context includes
 *     PropertySignature and Kind/Version style type aliases.
 *   - Product JSON (object keys/values, arrays, nested values), except
 *     fixture/corpus/.auth, tsconfig*, CHANGELOG and lockfiles. JSON keys count
 *     as identifiers even when they contain spaces.
 *   - Every file path directory segment and file name in the repository,
 *     including lockfile-only directories; code/JSON content is scanned across
 *     the whole repository, not just legacy roots.
 *   - ALL non-TS/JS-family code and non-JSON CONTENT (YAML/shell/HTML/CSS/
 *     PowerShell/.conf/.template/Markdown/TOML/XML/env/Dockerfile, Vue/Svelte/
 *     MDX and other source formats) is intentionally NOT scanned in R1-0; it
 *     is deferred to an R1-5 slice with reviewed parsers. Their paths are
 *     still counted. This is a registered scope gap, not a claim of full
 *     config coverage.
 *
 * Excluded path segments at any depth: itwinjs-core, .claude, .superpowers,
 * dist, editor lib, node_modules, coverage, test-results, .git. Excluded
 * top-level only: docs, build, out, dist-backend, bench-out. Excluded content:
 * fixture/corpus/.auth JSON, tsconfig*, CHANGELOG, lockfiles, the allowlist's
 * own files, and one generated minified bundle. Missing roots fail closed.
 *
 * Usage:
 *   node scripts/check-naming-allowlist.mjs            # check (default)
 *   node scripts/check-naming-allowlist.mjs --check    # explicit check
 *   node scripts/check-naming-allowlist.mjs --update   # reviewed baseline update
 *   ... --update --allow-increase <reason>             # explicit; reason stored
 */

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_BASELINE = join(REPO_ROOT, 'scripts', 'naming-allowlist-baseline.json');
const DEFAULT_ROOTS = ['.'];
const GENERATIONS = ['V1', 'V2', 'V3', 'V192'];
const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);
const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'coverage',
  'test-results',
  'dist',
  '.superpowers',
  '.claude',
  'itwinjs-core',
]);
const EXCLUDED_PATHS = new Set([
  'scripts/check-naming-allowlist.mjs',
  'scripts/check-naming-allowlist.test.mjs',
  'scripts/naming-allowlist-baseline.json',
]);
const EXCLUDED_PATH_RE = /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/;
const GENERATED_FILES = new Set(['luban-cad/apps/web/public/scripts/parse-imdl-worker.js']);
const PATH_EXCLUDED_TOP = new Set(['docs', 'build', 'out', 'dist-backend', 'bench-out']);
const JSON_EXCLUDED_PATH = /(^|\/)(fixtures|__fixtures__|corpus|test-data|\.auth)(\/|$)/;
const JSON_EXCLUDED_FILES = /(^|\/)(tsconfig[^/]*\.json|CHANGELOG\.json|package-lock\.json)$/i;
const BASELINE_SCHEMA_VERSION = 2;
const FILE_UPPER = /V(192|[123])(?![0-9])/g;
const FILE_LOWER = /(?:^|[-_.])v(192|[123])(?=$|[-_.])/g;
const IDENT_UPPER = /V(192|[123])(?![0-9])/g;
const IDENT_LOWER = /(?:^|[_$])v(192|[123])(?=[A-Z_$])/g;
const WIRE_EXACT = /^v(192|[12])$/;
const WIRE_EXACT_V3 = /^v(192|[123])$/;
const WIRE_ERROR = /(?:rpc|persistent-ref)-v(192|[123])\//g;
const WIRE_PROPERTY = /^(?:(?:kind|mode|type|version|schema)s?|.*Versions?)$/;
const WIRE_TYPE_ALIAS = /^(?:Kind|Kinds|Mode|Modes|Type|Types|Version|Versions|Schema|Schemas|.*Versions?)$/;
const TOKEN_RE = /[A-Za-z_$][A-Za-z0-9_$]*(?:\.[0-9]+)?/g;

function emptyCounts() {
  return { V1: 0, V2: 0, V3: 0, V192: 0 };
}

function addCounts(target, source) {
  for (const generationName of GENERATIONS) target[generationName] += source[generationName];
  return target;
}

function generation(prefix, digits) {
  return `${prefix}${digits}`;
}

function isEditorLib(relPath) {
  return /^luban-cad\/packages\/editor\/[^/]+\/lib\//.test(relPath);
}

function isPathExcluded(relPath) {
  const segments = relPath.split('/');
  if (segments.some((segment) => EXCLUDED_DIRS.has(segment))) return true;
  if (segments[0] && PATH_EXCLUDED_TOP.has(segments[0])) return true;
  return isEditorLib(`${relPath}/`);
}

function countPathSegments(relPath) {
  const counts = emptyCounts();
  for (const segment of relPath.split('/')) addCounts(counts, countFileName(segment));
  return counts;
}

function isScannableJson(relPath) {
  return !JSON_EXCLUDED_PATH.test(relPath) && !JSON_EXCLUDED_FILES.test(relPath);
}

let cachedTypeScript;
function loadTypeScript() {
  if (cachedTypeScript) return cachedTypeScript;
  const candidates = [
    join(REPO_ROOT, 'luban-cad', 'packages', 'shared', 'package.json'),
    join(REPO_ROOT, 'luban-cad', 'package.json'),
  ];
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      cachedTypeScript = createRequire(candidate)('typescript');
      return cachedTypeScript;
    } catch {
      // Try the next workspace layout.
    }
  }
  throw new Error('cannot resolve the TypeScript parser; run the workspace install first');
}

export function countIdentifierToken(token) {
  const counts = emptyCounts();
  for (const match of token.matchAll(IDENT_UPPER)) counts[generation('V', match[1])] += 1;
  for (const match of token.matchAll(IDENT_LOWER)) counts[generation('V', match[1])] += 1;
  return counts;
}

/** Generation atoms in a string literal; prose containing whitespace is ignored. */
export function countStringLiteral(text, allowV3Wire = false) {
  const counts = emptyCounts();
  const exact = (allowV3Wire ? WIRE_EXACT_V3 : WIRE_EXACT).exec(text);
  if (exact) {
    counts[generation('V', exact[1])] += 1;
    return counts;
  }
  const errors = [...text.matchAll(WIRE_ERROR)];
  if (errors.length > 0) {
    for (const match of errors) counts[generation('V', match[1])] += 1;
    return counts;
  }
  if (!/\s/.test(text)) {
    for (const match of text.matchAll(TOKEN_RE)) {
      addCounts(counts, countIdentifierToken(match[0]));
    }
    const lowerWire = allowV3Wire
      ? /(?<![A-Za-z0-9_$])v(192|[123])(?![A-Za-z0-9_$])/g
      : /(?<![A-Za-z0-9_$])v(192|[12])(?![A-Za-z0-9_$])/g;
    for (const match of text.matchAll(lowerWire)) counts[generation('V', match[1])] += 1;
  }
  return counts;
}

/** JSON key names are identifiers even when they contain spaces. */
export function countKeyName(text) {
  const counts = emptyCounts();
  for (const match of text.matchAll(TOKEN_RE)) addCounts(counts, countIdentifierToken(match[0]));
  for (const match of text.matchAll(/(?<![A-Za-z0-9_$])v(192|[123])(?![A-Za-z0-9_$])/g)) {
    counts[generation('V', match[1])] += 1;
  }
  return counts;
}

export function countFileName(name) {
  const counts = emptyCounts();
  for (const match of name.matchAll(FILE_UPPER)) counts[generation('V', match[1])] += 1;
  for (const match of name.matchAll(FILE_LOWER)) counts[generation('V', match[1])] += 1;
  return counts;
}

function scriptKind(ts, ext) {
  switch (ext) {
    case '.tsx':
      return ts.ScriptKind.TSX;
    case '.jsx':
      return ts.ScriptKind.JSX;
    case '.js':
    case '.mjs':
    case '.cjs':
      return ts.ScriptKind.JS;
    default:
      return ts.ScriptKind.TS;
  }
}

function unwrapExpression(ts, node) {
  let current = node;
  while (
    current &&
    (ts.isAsExpression(current) ||
      ts.isParenthesizedExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isTypeAssertionExpression(current) ||
      ts.isNonNullExpression(current))
  ) {
    current = current.expression;
  }
  return current;
}

function wireName(ts, name) {
  if (!name) return false;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return WIRE_PROPERTY.test(name.text);
  if (ts.isComputedPropertyName(name)) {
    const expression = unwrapExpression(ts, name.expression);
    return !!(expression && ts.isStringLiteral(expression) && WIRE_PROPERTY.test(expression.text));
  }
  if (ts.isElementAccessExpression(name)) {
    const argument = unwrapExpression(ts, name.argumentExpression);
    return !!(argument && ts.isStringLiteral(argument) && WIRE_PROPERTY.test(argument.text));
  }
  return false;
}

function wireExpression(ts, node) {
  const current = unwrapExpression(ts, node);
  if (!current) return false;
  if (ts.isIdentifier(current)) return WIRE_PROPERTY.test(current.text);
  if (ts.isPropertyAccessExpression(current)) return wireName(ts, current.name);
  if (ts.isElementAccessExpression(current)) return wireName(ts, current);
  return false;
}

function isWireContext(ts, node) {
  let current = node;
  let parent = current.parent;
  while (
    parent &&
    (ts.isAsExpression(parent) ||
      ts.isParenthesizedExpression(parent) ||
      ts.isSatisfiesExpression(parent) ||
      ts.isTypeAssertionExpression(parent) ||
      ts.isNonNullExpression(parent) ||
      ts.isConditionalExpression(parent) ||
      ts.isJsxExpression(parent) ||
      (ts.isBinaryExpression(parent) && /^(\|\||&&|\?\?)$/.test(parent.operatorToken.getText())))
  ) {
    current = parent;
    parent = current.parent;
  }
  if (!parent) return false;
  if (ts.isLiteralTypeNode(parent)) {
    let typeParent = parent.parent;
    while (
      typeParent &&
      (ts.isUnionTypeNode(typeParent) ||
        ts.isIntersectionTypeNode(typeParent) ||
        ts.isParenthesizedTypeNode(typeParent))
    ) {
      typeParent = typeParent.parent;
    }
    if (
      typeParent &&
      (ts.isPropertySignature(typeParent) ||
        ts.isPropertyDeclaration(typeParent) ||
        ts.isPropertyAssignment(typeParent))
    ) {
      return wireName(ts, typeParent.name);
    }
    if (typeParent && ts.isTypeAliasDeclaration(typeParent)) {
      return WIRE_TYPE_ALIAS.test(typeParent.name.text);
    }
    return false;
  }
  if (
    ts.isPropertyAssignment(parent) ||
    ts.isPropertyDeclaration(parent) ||
    ts.isPropertySignature(parent) ||
    ts.isJsxAttribute(parent)
  ) {
    return wireName(ts, parent.name);
  }
  if (ts.isBinaryExpression(parent) && /^(!==|===|!=|==|=)$/.test(parent.operatorToken.getText())) {
    return wireExpression(ts, parent.left === current ? parent.right : parent.left);
  }
  if (ts.isCaseClause(parent)) {
    const block = parent.parent;
    const statement = block?.parent;
    return !!(statement && ts.isSwitchStatement(statement) && wireExpression(ts, statement.expression));
  }
  return false;
}

function countTypeScript(text, ext, absPath) {
  const ts = loadTypeScript();
  const source = ts.createSourceFile(absPath, text, ts.ScriptTarget.Latest, true, scriptKind(ts, ext));
  const counts = emptyCounts();
  const visit = (node) => {
    if (ts.isPrivateIdentifier(node)) addCounts(counts, countIdentifierToken(node.text));
    else if (ts.isTemplateExpression(node)) {
      const allowV3 = isWireContext(ts, node);
      addCounts(counts, countStringLiteral(node.head.text, allowV3));
      for (const span of node.templateSpans) {
        addCounts(counts, countStringLiteral(span.literal.text, allowV3));
      }
    } else if (typeof ts.isTemplateLiteralTypeNode === 'function' && ts.isTemplateLiteralTypeNode(node)) {
      const allowV3 = isWireContext(ts, node);
      addCounts(counts, countStringLiteral(node.head.text, allowV3));
      for (const span of node.templateSpans) {
        addCounts(counts, countStringLiteral(span.literal.text, allowV3));
      }
    } else if (ts.isIdentifier(node)) addCounts(counts, countIdentifierToken(node.text));
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      addCounts(counts, countStringLiteral(node.text, isWireContext(ts, node)));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return counts;
}

function countJson(text) {
  const counts = emptyCounts();
  const visit = (value, key = null, allowV3 = false) => {
    const allow = allowV3 || (key !== null && WIRE_PROPERTY.test(key));
    if (typeof value === 'string') {
      addCounts(counts, countStringLiteral(value, allow));
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item, key, allow);
      return;
    }
    if (value && typeof value === 'object') {
      for (const [childKey, item] of Object.entries(value)) {
        addCounts(counts, countKeyName(childKey));
        visit(item, childKey, allow);
      }
    }
  };
  visit(JSON.parse(text));
  return counts;
}

export function collectCounts(repoRoot, roots = DEFAULT_ROOTS) {
  const counts = {};
  for (const root of roots) {
    const absRoot = join(repoRoot, root);
    if (!existsSync(absRoot)) {
      throw new Error(`expected scan root missing: ${root}`);
    }
  }

  // Phase 1: every path segment in the repository (excluding vendored/build/
  // historical areas) is frozen, even if the file content is out of scope.
  const walkPaths = (absPath) => {
    const relPath = relative(repoRoot, absPath).split('\\').join('/');
    if (relPath !== '' && isPathExcluded(relPath)) return;
    const stat = statSync(absPath);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(absPath)) {
        if (EXCLUDED_DIRS.has(entry)) continue;
        walkPaths(join(absPath, entry));
      }
      return;
    }
    if (!stat.isFile() || relPath === '') return;
    const pathCounts = countPathSegments(relPath);
    if (GENERATIONS.some((generationName) => pathCounts[generationName] > 0)) {
      counts[relPath] = pathCounts;
    }
  };
  walkPaths(join(repoRoot, '.'));

  // Phase 2: AST/JSON content in the declared roots only.
  const visitContent = (absPath) => {
    const relPath = relative(repoRoot, absPath).split('\\').join('/');
    if (isPathExcluded(relPath)) return;
    const stat = statSync(absPath);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(absPath)) {
        if (EXCLUDED_DIRS.has(entry)) continue;
        visitContent(join(absPath, entry));
      }
      return;
    }
    if (!stat.isFile()) return;
    const name = basename(absPath);
    if (EXCLUDED_PATHS.has(relPath) || EXCLUDED_PATH_RE.test(relPath) || GENERATED_FILES.has(relPath)) return;
    const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
    let contentCounts = emptyCounts();
    if (CODE_EXTENSIONS.has(ext)) {
      contentCounts = countTypeScript(readFileSync(absPath, 'utf8'), ext, absPath);
    } else if (ext === '.json' && isScannableJson(relPath)) {
      contentCounts = countJson(readFileSync(absPath, 'utf8'));
    }
    if (!GENERATIONS.some((generationName) => contentCounts[generationName] > 0)) return;
    const fileCounts = counts[relPath] ?? countPathSegments(relPath);
    addCounts(fileCounts, contentCounts);
    counts[relPath] = fileCounts;
  };
  for (const root of roots) visitContent(join(repoRoot, root));

  const sorted = {};
  for (const key of Object.keys(counts).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    sorted[key] = counts[key];
  }
  return sorted;
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function validateBaseline(baseline) {
  if (!isPlainObject(baseline)) throw new Error('baseline must be an object');
  if (baseline.schemaVersion !== BASELINE_SCHEMA_VERSION) {
    throw new Error(`baseline schemaVersion must be ${BASELINE_SCHEMA_VERSION}`);
  }
  if (!isPlainObject(baseline.counts)) throw new Error('baseline counts must be an object');
  if (!Number.isInteger(baseline.files) || baseline.files < 0) throw new Error('baseline.files must be an integer');
  if (!Number.isInteger(baseline.total) || baseline.total < 0) throw new Error('baseline.total must be an integer');
  if (
    baseline.updateReason !== undefined &&
    (typeof baseline.updateReason !== 'string' || baseline.updateReason.trim() === '')
  ) {
    throw new Error('baseline.updateReason must be a non-empty string when present');
  }
  let total = 0;
  for (const [file, counts] of Object.entries(baseline.counts)) {
    if (!isPlainObject(counts)) throw new Error(`baseline counts for ${file} must be an object`);
    const keys = Object.keys(counts).sort();
    if (keys.join(',') !== [...GENERATIONS].sort().join(',')) {
      throw new Error(`baseline counts for ${file} must have exactly ${GENERATIONS.join('/')}`);
    }
    let fileTotal = 0;
    for (const generationName of GENERATIONS) {
      const value = counts[generationName];
      if (!Number.isInteger(value) || value < 0) {
        throw new Error(`baseline count ${file}.${generationName} must be a non-negative integer`);
      }
      fileTotal += value;
    }
    if (fileTotal === 0) throw new Error(`baseline counts for ${file} must not be all zero`);
    total += fileTotal;
  }
  if (baseline.files !== Object.keys(baseline.counts).length) {
    throw new Error(`baseline.files=${baseline.files} but counts has ${Object.keys(baseline.counts).length} files`);
  }
  if (baseline.total !== total) throw new Error(`baseline.total=${baseline.total} but counts sum to ${total}`);
  return { files: baseline.files, total: baseline.total };
}

export function evaluateBaseline(current, baseline) {
  const problems = [];
  for (const [file, counts] of Object.entries(current)) {
    const allowed = baseline.counts?.[file];
    for (const generationName of GENERATIONS) {
      const value = counts[generationName] ?? 0;
      if (value === 0) continue;
      if (!allowed) {
        problems.push(`${file}: new file with ${value} ${generationName} token(s)`);
        break;
      }
      if (value > allowed[generationName]) {
        problems.push(`${file}: ${generationName} ${value} > baseline ${allowed[generationName]}`);
      }
    }
  }
  return problems;
}

function normalizeCounts(counts) {
  const sorted = {};
  for (const file of Object.keys(counts).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    sorted[file] = {};
    for (const generationName of GENERATIONS) sorted[file][generationName] = counts[file][generationName] ?? 0;
  }
  return sorted;
}

/** Write a new baseline; refuses any per-generation increase unless a reason is supplied. */
export function updateBaseline(current, baselinePath, allowIncrease = null) {
  if (allowIncrease !== null && (typeof allowIncrease !== 'string' || allowIncrease.trim() === '')) {
    throw new Error('--allow-increase requires a non-empty reason');
  }
  let previousReason;
  if (existsSync(baselinePath)) {
    const old = JSON.parse(readFileSync(baselinePath, 'utf8'));
    validateBaseline(old);
    previousReason = old.updateReason;
    const problems = evaluateBaseline(current, old);
    if (problems.length > 0 && allowIncrease === null) {
      return { ok: false, problems };
    }
    if (problems.length > 0) {
      console.warn(`naming-allowlist: baseline increase allowed (${allowIncrease}):`);
      for (const problem of problems) console.warn(`  - ${problem}`);
    }
  }
  const counts = normalizeCounts(current);
  const total = Object.values(counts).reduce(
    (sum, fileCounts) => sum + GENERATIONS.reduce((fileSum, generationName) => fileSum + fileCounts[generationName], 0),
    0,
  );
  const baseline = {
    schemaVersion: BASELINE_SCHEMA_VERSION,
    rule: 'P0-11 R0 allowlist: per-generation counts frozen; refactors may only decrease them.',
    token: 'V1/V2/V3/V192 AST identifiers/strings, product JSON, file names and directory segments',
    files: Object.keys(counts).length,
    total,
    counts,
  };
  if (allowIncrease !== null) baseline.updateReason = allowIncrease.trim();
  else if (previousReason) baseline.updateReason = previousReason;
  writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
  return { ok: true, files: baseline.files, total };
}

function requireValue(argv, index, flag) {
  const value = argv[index];
  if (value === undefined || value.startsWith('--')) {
    console.error(`${flag} requires a value`);
    process.exit(2);
  }
  return value;
}

function parseArgs(argv) {
  const args = { update: false, baseline: DEFAULT_BASELINE, roots: DEFAULT_ROOTS, allowIncrease: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') args.update = false;
    else if (arg === '--update') args.update = true;
    else if (arg === '--allow-increase') {
      args.allowIncrease = requireValue(argv, ++i, '--allow-increase');
    } else if (arg === '--baseline') {
      args.baseline = resolve(requireValue(argv, ++i, '--baseline'));
    } else if (arg === '--root') {
      args.roots = [requireValue(argv, ++i, '--root')];
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/check-naming-allowlist.mjs [--check|--update] [--allow-increase <reason>] [--baseline <file>] [--root <dir>]',
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  if (!args.update && args.allowIncrease !== null) {
    console.error('--allow-increase is only valid with --update');
    process.exit(2);
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  let current;
  try {
    current = collectCounts(REPO_ROOT, args.roots);
  } catch (error) {
    console.error(`naming-allowlist: ${error.message}`);
    process.exit(2);
  }
  const total = Object.values(current).reduce(
    (sum, fileCounts) => sum + GENERATIONS.reduce((fileSum, generationName) => fileSum + fileCounts[generationName], 0),
    0,
  );

  if (args.update) {
    let result;
    try {
      result = updateBaseline(current, args.baseline, args.allowIncrease);
    } catch (error) {
      console.error(`naming-allowlist: ${error.message}`);
      process.exit(2);
    }
    if (!result.ok) {
      console.error('naming-allowlist: refusing to increase the baseline without --allow-increase <reason>:');
      for (const problem of result.problems) console.error(`  - ${problem}`);
      process.exit(1);
    }
    console.log(`naming-allowlist: wrote ${args.baseline} (${result.files} files, ${result.total} tokens)`);
    return;
  }

  if (!existsSync(args.baseline)) {
    console.error(`naming-allowlist: baseline missing: ${args.baseline}`);
    process.exit(2);
  }
  let baseline;
  try {
    baseline = JSON.parse(readFileSync(args.baseline, 'utf8'));
    validateBaseline(baseline);
  } catch (error) {
    console.error(`naming-allowlist: invalid baseline: ${error.message}`);
    process.exit(2);
  }
  const problems = evaluateBaseline(current, baseline);
  if (problems.length > 0) {
    console.error('naming-allowlist: new or increasing generation identifiers (P0-11 R0 allowlist):');
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error('Use semantic names; do not add V1/V2/V3/V192. Baseline updates require review.');
    process.exit(1);
  }
  console.log(
    `naming-allowlist: OK (${Object.keys(current).length} files, ${total} tokens; baseline ${baseline.total} tokens)`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
