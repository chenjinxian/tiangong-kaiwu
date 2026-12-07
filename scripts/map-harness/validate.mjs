#!/usr/bin/env node
/**
 * MAP AG0 harness 骨架自检（工具脚手架，非产品代码）。
 *
 * 作用：验证 P0 不变量映射与 corpus 清单的结构完整性，保证每个 P0 不变量都有
 * owner/harness/fixture/negative/acceptance，且引用的 corpus suite 存在。
 * 这不是架构不变量通过证据；只证明 harness 骨架自洽、可被 CI 调用。
 *
 * 用法：node scripts/map-harness/validate.mjs
 * 退出码：0 = 结构自洽；1 = 存在缺项/不一致。
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(here, name), "utf8"));

const inv = read("invariants.json");
const corpus = read("corpus-manifest.json");

const errors = [];
const suiteIds = new Set(corpus.suites.map((s) => s.id));
const invariantIds = new Set();

for (const v of inv.invariants) {
  const need = ["id", "statement", "ownerRole", "harnessPath", "phase", "status"];
  for (const k of need) {
    if (v[k] === undefined || v[k] === null || v[k] === "") {
      errors.push(`${v.id ?? "<missing-id>"}: 缺字段 ${k}`);
    }
  }
  if (invariantIds.has(v.id)) errors.push(`${v.id}: id 重复`);
  invariantIds.add(v.id);

  if (!Array.isArray(v.fixtures) || v.fixtures.length === 0) {
    errors.push(`${v.id}: 至少需要一个 fixture`);
  }
  if (!Array.isArray(v.negatives) || v.negatives.length === 0) {
    errors.push(`${v.id}: 至少需要一个 negative`);
  }
  if (!Array.isArray(v.acceptance) || v.acceptance.length === 0) {
    errors.push(`${v.id}: 至少需要一个 acceptance(AT)`);
  }
  for (const at of v.acceptance ?? []) {
    if (!/^AT-\d{2}$/.test(at)) errors.push(`${v.id}: acceptance 非 AT-xx 形式: ${at}`);
  }
  if (v.status !== "not-run") {
    errors.push(`${v.id}: AG0 骨架阶段 status 必须为 not-run，实际 ${v.status}`);
  }
}

// 每个 invariant 的 harnessPath 必须指向一个已登记的 corpus suite。
const suiteByPath = new Map(corpus.suites.map((s) => [s.path, s]));
for (const v of inv.invariants) {
  const rel = (v.harnessPath ?? "").replace(/^scripts\/map-harness\//, "");
  if (!suiteByPath.has(rel)) {
    errors.push(`${v.id}: harnessPath 未在 corpus-manifest 登记: ${rel}`);
  }
}

// 每个 invariant 至少引用一个 AT，且 AT 在 01..25 范围内。
for (const v of inv.invariants) {
  for (const at of v.acceptance ?? []) {
    const n = Number(at.slice(3));
    if (!(n >= 1 && n <= 25)) errors.push(`${v.id}: acceptance 超出 AT-01..25: ${at}`);
  }
}

// 已登记的 fixture 必须存在、可解析，并保持 skeleton case 的结构完整。
// negative counterpart 可按负例的 counterpartOf（string 或 string[]）显式声明；
// 未显式声明时，同 suite、同 kind 的负例视为该正例的类别级 counterpart。
const warnings = [];
const suiteSummaries = [];
const allowedOutcomes = new Set(["exact-target", "fail-closed", "unsupported"]);
const requiredCaseFields = ["id", "kind", "given", "when", "then", "expectedOutcome", "negative"];
let fixtureFileCount = 0;
let totalCaseCount = 0;

for (const suite of corpus.suites) {
  const summary = { id: suite.id, files: 0, cases: 0, positive: 0, negative: 0 };
  const suiteCases = [];
  const caseIds = new Set();

  if (!Array.isArray(suite.fixtures)) {
    errors.push(`${suite.id}: fixtures 必须是相对路径数组（无 fixture 的 skeleton suite 使用 []）`);
  }

  for (const fixturePath of suite.fixtures ?? []) {
    summary.files += 1;
    if (typeof fixturePath !== "string" || fixturePath.length === 0) {
      errors.push(`${suite.id}: fixture 路径必须是非空字符串`);
      continue;
    }

    const absolutePath = resolve(here, fixturePath);
    const rel = relative(here, absolutePath);
    if (isAbsolute(fixturePath) || rel.startsWith("..") || isAbsolute(rel)) {
      errors.push(`${suite.id}: fixture 必须是 scripts/map-harness 内的相对路径: ${fixturePath}`);
      continue;
    }
    if (!existsSync(absolutePath)) {
      errors.push(`${suite.id}: fixture 不存在: ${fixturePath}`);
      continue;
    }

    let fixture;
    try {
      fixture = JSON.parse(readFileSync(absolutePath, "utf8"));
      fixtureFileCount += 1;
    } catch (error) {
      errors.push(`${suite.id}: fixture 无法解析 ${fixturePath}: ${error.message}`);
      continue;
    }

    if (fixture.suite !== suite.id) {
      errors.push(`${suite.id}: fixture suite 不匹配 ${fixturePath}: ${fixture.suite ?? "<missing>"}`);
    }
    if (fixture.schemaVersion !== 1) {
      errors.push(`${suite.id}: fixture schemaVersion 必须为 1: ${fixturePath}`);
    }
    if (fixture.status !== "skeleton") {
      errors.push(`${suite.id}: fixture status 必须为 skeleton: ${fixturePath}`);
    }
    if (!Array.isArray(fixture.cases)) {
      errors.push(`${suite.id}: fixture cases 必须是数组: ${fixturePath}`);
      continue;
    }

    for (const [index, c] of fixture.cases.entries()) {
      const caseLabel = `${suite.id}/${c?.id ?? `<case-${index}>`}`;
      for (const key of requiredCaseFields) {
        if (c?.[key] === undefined || c?.[key] === null || c?.[key] === "") {
          errors.push(`${caseLabel}: 缺字段 ${key} (${fixturePath})`);
        }
      }
      if (typeof c?.id !== "string" || c.id.length === 0) {
        errors.push(`${caseLabel}: id 必须是非空字符串`);
      } else if (caseIds.has(c.id)) {
        errors.push(`${caseLabel}: case id 在 suite 内重复`);
      } else {
        caseIds.add(c.id);
      }
      if (typeof c?.kind !== "string" || c.kind.length === 0) {
        errors.push(`${caseLabel}: kind 必须是非空字符串`);
      }
      if (typeof c?.negative !== "boolean") {
        errors.push(`${caseLabel}: negative 必须是 boolean`);
      }
      if (!allowedOutcomes.has(c?.expectedOutcome)) {
        errors.push(`${caseLabel}: expectedOutcome 非法: ${c?.expectedOutcome ?? "<missing>"}`);
      }
      if (c?.status !== "skeleton") {
        errors.push(`${caseLabel}: case status 必须为 skeleton`);
      }

      summary.cases += 1;
      totalCaseCount += 1;
      if (c?.negative === true) summary.negative += 1;
      if (c?.negative === false) summary.positive += 1;
      suiteCases.push(c);
    }
  }

  if (Array.isArray(suite.negatives) && suite.negatives.length > 0) {
    const negativeCases = suiteCases.filter((c) => c?.negative === true);
    const negativeKinds = new Set(negativeCases.map((c) => c.kind));
    const explicitCounterparts = new Set();
    for (const negativeCase of negativeCases) {
      const links = Array.isArray(negativeCase.counterpartOf)
        ? negativeCase.counterpartOf
        : [negativeCase.counterpartOf];
      for (const link of links) {
        if (typeof link === "string" && link.length > 0) explicitCounterparts.add(link);
      }
    }
    for (const c of suiteCases) {
      if (c?.negative === false && !negativeKinds.has(c.kind) && !explicitCounterparts.has(c.id)) {
        warnings.push(`${suite.id}/${c.id}: suite 声明需要 negatives，但该正例缺少同 kind 或显式 negative counterpart`);
      }
    }
  }

  suiteSummaries.push(summary);
}

console.log("MAP corpus fixture 统计（全部 skeleton，未执行）：");
for (const s of suiteSummaries) {
  console.log(`  ${s.id}: ${s.cases} cases (${s.positive} positive / ${s.negative} negative), ${s.files} fixture file(s)`);
}
for (const warning of warnings) console.warn(`MAP harness 自检 WARN：${warning}`);

if (errors.length > 0) {
  console.error(`MAP harness 自检 FAIL：${errors.length} 项问题`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`MAP harness 自检 PASS：${inv.invariants.length} 个 P0 不变量均有 owner/harness/fixture/negative/acceptance，`);
console.log(`${corpus.suites.length} 个 corpus suite 已登记（全部 skeleton，非通过证据）。`);
console.log(`${fixtureFileCount} 个 fixture 文件、${totalCaseCount} 个 case 已解析；negative counterpart 提示 ${warnings.length} 项。`);
console.log("说明：本自检只证明 harness 骨架与 fixture 结构自洽；所有 case 均为 skeleton，架构不变量均未运行（status=not-run），不是执行结果或通过证据。");
process.exit(0);
