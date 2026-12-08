#!/usr/bin/env node
// Legacy auto-parse helper. It writes an .autogen.json sidecar and must never
// overwrite the curated docs/parity/part-studio-interface-registry.json.
// The curated registry is validated by docs/parity/validate-registry.mjs.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const specPath = process.argv[2];
if (!specPath) {
  console.error("Usage: node scripts/generate-part-studio-interface-registry.mjs <spec.md>");
  process.exit(2);
}

const needsReviewPath = path.join(
  repoRoot,
  "docs",
  "parity",
  "part-studio-interface-needs-review.json",
);
const outputPath = path.join(
  repoRoot,
  "docs",
  "parity",
  "part-studio-interface-registry.autogen.json",
);

const spec = fs.readFileSync(specPath, "utf8");
const lines = spec.split(/\r?\n/);
const needsReview = JSON.parse(fs.readFileSync(needsReviewPath, "utf8"));
const specVersion = spec.match(/^\| 版本 \| \*\*(v\d+\.\d+)/m)?.[1] ?? "unknown";

const FAMILIES = ["S1", "S2", "F1", "F2", "F3", "X"];
const AVAILABILITY_ORDER = ["Sketch", "PartStudio", "Assembly", "Drawing"];
const CONSTRAINT_HEADING = "3.5.2";
const AUTOMATIC_CONSTRAINT_HEADING = "3.5.3";
const SUMMARY_SECTIONS = ["3.6", "3.7", "3.8", "3.9", "3.10", "3.11", "3.12", "3.13"];

const VARIANTS = {
  "Sketch/circle": "centerPoint; threePoint",
  "Sketch/arc": "centerPoint; threePoint; tangent",
  "Sketch/rectangle": "corner; centerPoint; aligned",
  "Sketch/polygon": "inscribed; circumscribed",
  "Sketch/pattern": "linear; circular",
  "PartStudio/pattern": "linear; circular",
};

const NAME_OVERRIDES = {
  "Sketch/pattern": "草图阵列",
};

const TABLE_ID_ALIASES = {
  "3.7": {
    "Sketch Linear Pattern": "Sketch/pattern",
    "Sketch Circular Pattern": "Sketch/pattern",
    "Sketch Mirror": "Sketch/mirror",
    "Transform Sketch": "Sketch/transform",
    "Insert DXF or DWG": "Sketch/insert_dwg_or_dxf",
  },
  "3.12": {
    "Sheet Metal Modify Joint": "PartStudio/sheet_metal_joint",
    "Sheet Metal Table and Flat View": "PartStudio/sheet_metal_table",
  },
};

const LEGACY_BY_INTERFACE = {
  "PartStudio/extrude": ["extrude", "faceExtrude"],
  "PartStudio/boolean": ["booleanAdd", "booleanSubtract", "booleanBodies"],
  "PartStudio/fillet": ["fillet"],
  "PartStudio/chamfer": ["chamfer"],
  "PartStudio/shell": ["shell"],
  "PartStudio/revolve": ["revolve"],
  "PartStudio/loft": ["loft"],
  "PartStudio/sweep": ["sweep"],
  "PartStudio/mirror": ["mirror", "featureMirror"],
  "PartStudio/pattern": ["pattern", "featurePattern"],
  "PartStudio/hole": ["hole"],
  "PartStudio/plane": ["cPlane"],
  "PartStudio/transform": ["transform"],
  "PartStudio/split": ["splitPart"],
  "PartStudio/move_face": ["moveFace"],
  "PartStudio/draft": ["draft"],
};

const ALL_LEGACY_TYPES = [
  "extrude",
  "booleanAdd",
  "booleanSubtract",
  "fillet",
  "chamfer",
  "shell",
  "revolve",
  "loft",
  "sweep",
  "mirror",
  "pattern",
  "featurePattern",
  "featureMirror",
  "booleanBodies",
  "hole",
  "cPlane",
  "faceExtrude",
  "transform",
  "splitPart",
  "moveFace",
  "draft",
];

function cleanMarkdown(value) {
  return value
    .replace(/^\s*>\s?/, "")
    .replace(/^\s*-\s+/, "")
    .replace(/[`*]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseTableRows(blockLines) {
  const rows = [];
  for (let index = 0; index < blockLines.length; index += 1) {
    const line = blockLines[index];
    if (!line.trimStart().startsWith("|")) continue;
    const cells = line.trim().split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length === 0) continue;
    if (cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, "")))) continue;
    const first = cleanMarkdown(cells[0]);
    if (["工具", "特征", "约束", "主题", "项"].includes(first)) continue;
    rows.push({ cells, line: blockLines[index].lineNumber });
  }
  return rows;
}

function numberedLines(start, end) {
  return lines.slice(start, end).map((text, offset) => ({
    text,
    lineNumber: start + offset + 1,
  }));
}

function headingBlock(section) {
  const escaped = section.replaceAll(".", "\\.");
  const start = lines.findIndex((line) =>
    new RegExp(`^#{2,3} ${escaped}(?:\\s|$)`).test(line),
  );
  if (start < 0) throw new Error(`Spec section ${section} was not found`);
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^#{1,3}\s/.test(lines[index])) {
      end = index;
      break;
    }
  }
  return { start, end, lines: numberedLines(start + 1, end) };
}

function summaryTableBlock(section) {
  const escaped = section.replaceAll(".", "\\.");
  const start = lines.findIndex((line) => new RegExp(`^## ${escaped}(?:\\s|$)`).test(line));
  if (start < 0) throw new Error(`Spec summary section ${section} was not found`);
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^#{1,3}\s/.test(lines[index])) {
      end = index;
      break;
    }
  }
  return numberedLines(start + 1, end).map((entry) => {
    entry.lineNumber = entry.lineNumber;
    return entry.text;
  });
}

function tableForSummarySection(section) {
  const escaped = section.replaceAll(".", "\\.");
  const start = lines.findIndex((line) => new RegExp(`^## ${escaped}(?:\\s|$)`).test(line));
  if (start < 0) throw new Error(`Spec summary section ${section} was not found`);
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^#{1,3}\s/.test(lines[index])) {
      end = index;
      break;
    }
  }
  const block = lines.slice(start + 1, end);
  const rows = [];
  for (let offset = 0; offset < block.length; offset += 1) {
    const line = block[offset];
    if (!line.trimStart().startsWith("|")) continue;
    const cells = line.trim().split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length === 0) continue;
    if (cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, "")))) continue;
    const first = cleanMarkdown(cells[0]);
    if (["工具", "特征", "约束", "主题", "项"].includes(first)) continue;
    rows.push({ cells, line: start + offset + 2 });
  }
  return rows;
}

function tableForSubsection(section) {
  return parseTableRows(
    headingBlock(section).lines.map((entry) => {
      const text = entry.text;
      text.lineNumber = entry.lineNumber;
      return text;
    }),
  );
}

function tableRows(section) {
  if (SUMMARY_SECTIONS.includes(section)) return tableForSummarySection(section);
  const { start, end } = headingBlock(section);
  const rows = [];
  for (let index = start + 1; index < end; index += 1) {
    const line = lines[index];
    if (!line.trimStart().startsWith("|")) continue;
    const cells = line.trim().split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length === 0) continue;
    if (cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, "")))) continue;
    const first = cleanMarkdown(cells[0]);
    if (["工具", "特征", "约束", "主题", "项"].includes(first)) continue;
    rows.push({ cells, line: index + 1 });
  }
  return rows;
}

function familyFor(interfaceId, section) {
  if (section.startsWith("3.13")) return "X";
  if (section === "3.3" || /^3\.(?:8|9|10)(?:\.|$)/.test(section)) return "F1";
  if (section.startsWith("3.11")) return "F2";
  if (section.startsWith("3.12")) return "F3";
  if (section === "3.1" || section === "3.2" || /^3\.(?:4|5)(?:\.|$)/.test(section)) {
    return "S1";
  }
  if (/^3\.(?:6|7)(?:\.|$)/.test(section)) return "S2";
  return interfaceId.startsWith("Sketch/") ? "S2" : "F1";
}

function subsectionText(blockLines, title) {
  const start = blockLines.findIndex((line) => line.trim() === `#### ${title}`);
  if (start < 0) return [];
  const result = [];
  for (let index = start + 1; index < blockLines.length; index += 1) {
    if (/^#{1,4}\s/.test(blockLines[index])) break;
    result.push(blockLines[index]);
  }
  return result;
}

function extractSemantics(blockLines) {
  const text = subsectionText(blockLines, "Onshape 语义")
    .map(cleanMarkdown)
    .filter(Boolean)
    .join("；");
  if (text.length <= 500) return text;
  return `${text.slice(0, 497)}...`;
}

function extractAvailability(blockLines, family) {
  const text = subsectionText(blockLines, "可用位置").join(" ");
  const found = [];
  if (/\bSketch\b/.test(text)) found.push("Sketch");
  if (/\bPart Studio\b/.test(text)) found.push("PartStudio");
  if (/\bAssembly\b/.test(text)) found.push("Assembly");
  if (/\bDrawing\b/.test(text)) found.push("Drawing");
  if (found.length > 0) return found;
  return [family === "S1" || family === "S2" ? "Sketch" : "PartStudio"];
}

function extractAcceptance(blockLines) {
  const acceptance = { normal: [], boundary: [], failure: [] };
  const labels = { 正常: "normal", 边界: "boundary", 失败: "failure" };
  for (const line of subsectionText(blockLines, "验收")) {
    const match = line.match(/^\s*-\s*(正常|边界|失败)\s*[：:]\s*(.+?)\s*$/);
    if (!match) continue;
    const value = cleanMarkdown(match[2]);
    if (value && !acceptance[labels[match[1]]].includes(value)) {
      acceptance[labels[match[1]]].push(value);
    }
  }
  return acceptance;
}

function slugify(value) {
  return cleanMarkdown(value)
    .replace(/\([^)]*\)/g, "")
    .replace(/\b3D\b/gi, "3d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizedId(interfaceId) {
  return interfaceId.toLowerCase().replace(/[-_]/g, "");
}

const rowsById = new Map();
const detailedIdsByNormalized = new Map();
const collapsedTableRows = [];

function ensureRow(interfaceId, family, name, line, section) {
  let row = rowsById.get(interfaceId);
  if (!row) {
    row = {
      interfaceId,
      family,
      name,
      availability: [],
      detailedParts: [],
      tableSemantics: [],
      acceptance: { normal: [], boundary: [], failure: [] },
      refs: [],
      order: line,
      isConstraint: false,
      reviewStatuses: new Set(),
      hasDetailedClause: false,
    };
    rowsById.set(interfaceId, row);
  }
  row.order = Math.min(row.order, line);
  if (!row.refs.some((ref) => ref.section === section)) row.refs.push({ section, line });
  return row;
}

for (let index = 0; index < lines.length; index += 1) {
  const match = lines[index].match(
    /^###\s+(3(?:\.\d+)+)\s+`((?:PartStudio|Sketch)\/[a-z0-9_-]+)`\s*(.*)$/,
  );
  if (!match) continue;
  const [, section, interfaceId, rawName] = match;
  let end = lines.length;
  for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
    if (/^#{1,3}\s/.test(lines[cursor])) {
      end = cursor;
      break;
    }
  }
  const block = lines.slice(index + 1, end);
  const family = familyFor(interfaceId, section);
  const row = ensureRow(interfaceId, family, cleanMarkdown(rawName), index + 1, section);
  row.family = family;
  row.name = NAME_OVERRIDES[interfaceId] ?? cleanMarkdown(rawName);
  row.hasDetailedClause = true;
  row.detailedParts.push({
    name: cleanMarkdown(rawName),
    semantics: extractSemantics(block),
    section,
  });
  row.availability = AVAILABILITY_ORDER.filter(
    (place) =>
      row.availability.includes(place) || extractAvailability(block, family).includes(place),
  );
  const acceptance = extractAcceptance(block);
  for (const key of ["normal", "boundary", "failure"]) {
    for (const value of acceptance[key]) {
      if (!row.acceptance[key].includes(value)) row.acceptance[key].push(value);
    }
  }
  if (/^3\.(?:1|2|4)(?:\.|$)/.test(section) && interfaceId === "Sketch/coincident") {
    row.isConstraint = true;
  }
  detailedIdsByNormalized.set(normalizedId(interfaceId), interfaceId);
}

function tableInterfaceId(section, label) {
  const explicit = label.match(/`((?:PartStudio|Sketch)\/[a-z0-9_-]+)`/)?.[1];
  if (explicit) return explicit;
  const plainLabel = cleanMarkdown(label).replace(/\s*\([^)]*\)\s*/g, "").trim();
  const alias = TABLE_ID_ALIASES[section]?.[plainLabel];
  if (alias) return alias;
  const prefix = section === "3.13" || /^3\.(?:8|9|10|11|12)$/.test(section)
    ? "PartStudio"
    : "Sketch";
  const candidate = `${prefix}/${slugify(plainLabel)}`;
  return detailedIdsByNormalized.get(normalizedId(candidate)) ?? candidate;
}

function addTableRows(section, kind) {
  for (const tableRow of tableRows(section)) {
    const [rawLabel, rawSemantics = ""] = tableRow.cells;
    const label = cleanMarkdown(rawLabel).replace(/\s*\(`[^`]+`\)\s*/g, "").trim();
    const interfaceId = tableInterfaceId(section, rawLabel);
    const family = familyFor(interfaceId, section);
    const name = label
      .replace(/^Sketch (Linear|Circular) Pattern$/, "草图阵列")
      .replace(/^Sketch /, kind === "summary" && section === "3.7" ? "Sketch " : "");
    const row = ensureRow(interfaceId, family, name, tableRow.line, section);
    if (rowsById.get(interfaceId)?.hasDetailedClause) {
      collapsedTableRows.push(`${section}:${label}→${interfaceId}`);
    }
    const semantics = cleanMarkdown(rawSemantics);
    if (semantics && !row.tableSemantics.includes(semantics)) row.tableSemantics.push(semantics);
    if (kind === "manual-constraint") {
      row.isConstraint = true;
      row.family = "S1";
    }
    if (kind === "automatic-constraint") {
      if (label === "Automatic Inferencing") {
        row.isConstraint = true;
        row.tableSemantics.push(
          "绘制时自动推断并产生水平、垂直、中点、平行、重合等约束。",
        );
      } else if (label === "Quadrant") {
        row.isConstraint = true;
        row.tableSemantics.push("自动生成并维护圆/弧象限点相关的 Quadrant 约束。");
      }
    }
  }
}

addTableRows(CONSTRAINT_HEADING, "manual-constraint");
addTableRows(AUTOMATIC_CONSTRAINT_HEADING, "automatic-constraint");
for (const section of SUMMARY_SECTIONS) addTableRows(section, "summary");

function expandedArea(area) {
  const result = [];
  let prefix = "";
  for (const rawPart of area.split("+")) {
    const part = rawPart.trim();
    const match = part.match(/^(PartStudio|Sketch|Assembly|Drawing)\/([a-z0-9_-]+)$/);
    if (match) {
      prefix = match[1];
      result.push(part);
    } else if (prefix && /^[a-z0-9_-]+$/.test(part)) {
      result.push(`${prefix}/${part}`);
    }
  }
  return result;
}

for (const item of needsReview.items) {
  const directIds = expandedArea(item.area);
  for (const row of rowsById.values()) {
    const directMatch = directIds.includes(row.interfaceId);
    const constraintMatch = item.area.startsWith("skConstraint") && row.isConstraint;
    const imageMatch = item.area === "skImage" && row.interfaceId === "Sketch/insert_image";
    if (directMatch || constraintMatch || imageMatch) row.reviewStatuses.add(item.status);
  }
}

const mappedLegacy = new Set(Object.values(LEGACY_BY_INTERFACE).flat());
const missingLegacy = ALL_LEGACY_TYPES.filter((type) => !mappedLegacy.has(type));
if (missingLegacy.length > 0) {
  throw new Error(`Legacy FeatureTypes are not mapped: ${missingLegacy.join(", ")}`);
}

const interfaces = [...rowsById.values()]
  .sort((left, right) => left.order - right.order || left.interfaceId.localeCompare(right.interfaceId))
  .map((row) => {
    const refs = row.refs
      .sort((left, right) => left.line - right.line)
      .map((ref) => ref.section)
      .filter((section, index, all) => all.indexOf(section) === index);
    let semantics;
    if (row.detailedParts.length === 1) {
      semantics = row.detailedParts[0].semantics;
    } else if (row.detailedParts.length > 1) {
      semantics = row.detailedParts
        .map((part) => `${part.name}: ${part.semantics}`)
        .join("；");
    } else {
      semantics = row.tableSemantics.join("；");
    }
    if (!semantics) semantics = `${row.name} target interface; see the cited spec clause.`;
    const provenance = refs.map((section) => `§${section}`).join(", ");
    const evidenceStatus = row.reviewStatuses.has("needs-review")
      ? "needs-review"
      : row.reviewStatuses.has("live-required")
        ? "live-required"
        : row.hasDetailedClause
          ? "doc-explicit"
          : "doc-implied";
    const result = {
      interfaceId: row.interfaceId,
      family: row.family,
      name: NAME_OVERRIDES[row.interfaceId] ?? row.name,
      availability: AVAILABILITY_ORDER.filter((place) => row.availability.includes(place)),
      onshapeSemantics: `${semantics} [source: ${provenance}]`,
      evidenceStatus,
      paramsVersion: 0,
      acceptance: row.acceptance,
      migration: {
        fromLegacy: LEGACY_BY_INTERFACE[row.interfaceId]?.join(", ") ?? "none",
      },
    };
    if (result.availability.length === 0) {
      result.availability = [row.family === "S1" || row.family === "S2" ? "Sketch" : "PartStudio"];
    }
    if (VARIANTS[row.interfaceId]) {
      result.variant = VARIANTS[row.interfaceId];
      const ordered = {
        interfaceId: result.interfaceId,
        family: result.family,
        name: result.name,
        variant: result.variant,
        availability: result.availability,
        onshapeSemantics: result.onshapeSemantics,
        evidenceStatus: result.evidenceStatus,
        paramsVersion: result.paramsVersion,
        acceptance: result.acceptance,
        migration: result.migration,
      };
      return ordered;
    }
    return result;
  });

const familyCounts = Object.fromEntries(
  FAMILIES.map((family) => [family, interfaces.filter((row) => row.family === family).length]),
);
const nonConceptCount = interfaces.filter((row) => row.family !== "X").length;
const status = nonConceptCount === 122 ? "reconciled" : "unreconciled";
const countSummary = `Computed rows: ${interfaces.length} total, ${nonConceptCount} non-concept; families ${FAMILIES.map((family) => `${family}=${familyCounts[family]}`).join(", ")}.`;

const reconciledNotes = `${countSummary} 158→150 is reproduced by eight page collapses: Sketch/circle 2→1 (1), Sketch/arc 3→1 (2), Sketch/rectangle 3→1 (2), Sketch/polygon 2→1 (1), Sketch/pattern 2→1 (1), and PartStudio/pattern 2→1 (1). 150→122 removes the spec-declared 28 concept/metadata semantic topics; §3.13 retains its 19 table topics here as family X, with some rows grouping multiple topics, so total registry rows are not asserted to equal 150. Independently, 153→122 uses the §1 subdomain basis: 153 - 16 concept/UI/table/material pages - 7 metadata tools (Variable, Query Variable, Tag, Variable Table, Custom Tables, Hole Table, Inspection Table) - the same 8 variant-page collapses = 122. NR-008/NR-009 are applied conservatively to constraint rows; NR-010 maps to Sketch/insert_image.`;

const discrepancyNotes = `${countSummary} Discrepancy: the programmatic non-concept count is ${nonConceptCount}, not 122; status remains unreconciled and no count has been forced. Non-concept interface IDs: ${interfaces.filter((row) => row.family !== "X").map((row) => row.interfaceId).join(", ")}. Table rows collapsed into an existing detailed interface: ${collapsedTableRows.join("; ") || "none"}. Review the listed rows and the spec page-to-interface mapping before changing reconciliation.status.`;

const registry = {
  schemaVersion: 1,
  source: {
    spec: "ONSHAPE-PART-STUDIO-INTERFACE-SPEC",
    specVersion,
    pageCount: 158,
    semanticCount: 150,
    nonConceptCount: 122,
  },
  reconciliation: {
    subdomainSum: 153,
    status,
    dedupRules: [
      "Identical Onshape interfaceIds from detailed clauses and summary tables collapse into one row; detailed clauses supply doc-explicit evidence and acceptance bullets.",
      "Variant pages collapse into one interfaceId with variant: circle (centerPoint/threePoint), arc (centerPoint/threePoint/tangent), rectangle (corner/centerPoint/aligned), polygon (inscribed/circumscribed), and Sketch/PartStudio pattern (linear/circular).",
      "Automatic-constraint table entries Use and Intersection fold into Sketch/use and Sketch/intersection; Automatic Inferencing and Quadrant remain distinct S1 rows.",
      "§3.13 metadata/concept/table/material/MBD topics are family X and excluded from the non-concept count; §2.5 shared semantics do not create separate interfaces.",
      "Legacy FeatureType aliases are migration sources only and never create additional target interfaces.",
    ],
    notes: status === "reconciled" ? reconciledNotes : discrepancyNotes,
  },
  interfaces,
};

fs.writeFileSync(outputPath, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
console.log(`Wrote ${path.relative(repoRoot, outputPath)} (legacy auto-parse sidecar; curated registry untouched)`);
console.log(countSummary);
console.log(`Reconciliation: ${status}`);
