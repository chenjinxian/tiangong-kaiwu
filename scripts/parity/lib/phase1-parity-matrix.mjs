/**
 * Parse the Phase 1 Onshape parity matrix markdown into a machine-readable
 * planning artifact.
 *
 * This is a planning/acceptance index only. It is NOT a capability ledger,
 * NOT a Gate/Stage/release claim, and NOT an implementation authorization.
 * The normative source is Onshape live 1:1; FreeCAD is implementation
 * reference only.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const MATRIX_REL =
  'docs/architecture/PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md';
export const JSON_REL = 'docs/parity/phase1-parity-matrix.json';

const ID_RE = /^(SK-[CEKDG]\d{2}|F-\d+(?:-\d{2})?|FT-\d{2}|UI-\d{2})$/;
const XJ_STATUS = new Set(['M', 'C', 'P', 'S', 'U', 'F', 'B', 'X']);
const FC_LEVEL = new Set(['A', 'B', 'C', 'D']);
const PHASES = new Set(['P1A', 'P1B', 'P2']);
const PREREQS = new Set(['ID', 'EX', 'SO', 'DA', 'UI', 'KN', 'EV']);
const EVIDENCE = new Set(['E0', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6']);

function stripMarkdown(value) {
  return value
    .replace(/`/g, '')
    .replace(/\*\*/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function statusCodes(value) {
  if (/out-of-scope/i.test(value)) return ['X'];
  return [
    ...new Set(
      [...value.matchAll(/\b([MCPSUFB])\b/g)].map((match) => match[1]),
    ),
  ];
}

function freecadLevel(value) {
  const match = value.match(/^([ABCD])(?=[/\s（]|$)/);
  return match ? match[1] : null;
}

function parseEvidence(value) {
  // Expand ranges such as E0–E4 / E0-E4, then collect E<n> tokens.
  const expanded = value
    .replace(/–/g, '-')
    .replace(/E(\d)\s*-\s*E(\d)/g, (_, from, to) => {
      const codes = [];
      for (let i = Number(from); i <= Number(to); i += 1) codes.push(`E${i}`);
      return codes.join(' ');
    });
  return [...new Set([...expanded.matchAll(/E\d/g)].map((m) => m[0]))].sort();
}

function parsePrerequisites(value) {
  return value
    .split('/')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseMatrix(root) {
  const sourcePath = resolve(root, MATRIX_REL);
  const text = readFileSync(sourcePath, 'utf8');
  const lines = text.split(/\r?\n/);
  const rows = [];
  let section = '';

  for (const line of lines) {
    if (line.startsWith('## ')) {
      section = line.slice(3).trim();
      continue;
    }
    if (line.startsWith('### ')) {
      section = line.slice(4).trim();
      continue;
    }
    if (!line.startsWith('|')) continue;
    if (/^\|[\s:|-]+\|$/.test(line)) continue;

    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => stripMarkdown(cell.trim()));
    if (cells.length !== 7) continue;
    const id = cells[0];
    if (!ID_RE.test(id)) continue;

    const xjStatus = cells[2];
    const codes = statusCodes(xjStatus);
    const freecadReference = cells[3];
    const phase = cells[6];
    rows.push({
      id,
      section,
      onshapeBenchmark: cells[1],
      xjStatus,
      xjStatusCode: codes[0] ?? null,
      xjStatusCodes: codes,
      freecadReference,
      freecadLevel: freecadLevel(freecadReference),
      structuralPrerequisites: parsePrerequisites(cells[4]),
      evidence: parseEvidence(cells[5]),
      phase,
      phases: phase.split('/').map((item) => item.trim()),
      normativeSource: 'Onshape live 1:1 (Onshape Help secondary)',
      freecadRole: 'implementation-reference-only',
      onshapeEvidence: {
        status: 'not-collected',
        pointer: null,
        types: [],
      },
      acceptanceStatus: 'not-started',
      notes: '',
    });
  }

  return {
    text,
    rows,
    sha256: createHash('sha256').update(text).digest('hex'),
  };
}

function countByPrefix(rows) {
  const counts = {
    'sketch.creation': 0,
    'sketch.edit': 0,
    'sketch.constraints': 0,
    'sketch.dimensions': 0,
    'sketch.diagnostics': 0,
    features: 0,
    featureTree: 0,
    uiFramework: 0,
  };
  for (const row of rows) {
    if (row.id.startsWith('SK-C')) counts['sketch.creation'] += 1;
    else if (row.id.startsWith('SK-E')) counts['sketch.edit'] += 1;
    else if (row.id.startsWith('SK-K')) counts['sketch.constraints'] += 1;
    else if (row.id.startsWith('SK-D')) counts['sketch.dimensions'] += 1;
    else if (row.id.startsWith('SK-G')) counts['sketch.diagnostics'] += 1;
    else if (row.id.startsWith('FT-')) counts.featureTree += 1;
    else if (row.id.startsWith('UI-')) counts.uiFramework += 1;
    else if (row.id.startsWith('F-')) counts.features += 1;
  }
  return counts;
}

function countByPhase(rows) {
  const counts = {};
  for (const row of rows) {
    for (const phase of row.phases) {
      counts[phase] = (counts[phase] ?? 0) + 1;
    }
  }
  return counts;
}

function mergeMutableEvidence(rows, root) {
  const jsonPath = resolve(root, JSON_REL);
  if (!existsSync(jsonPath)) return rows;
  const existing = JSON.parse(readFileSync(jsonPath, 'utf8'));
  if (!Array.isArray(existing.rows)) return rows;
  const byId = new Map(existing.rows.map((row) => [row.id, row]));
  return rows.map((row) => {
    const previous = byId.get(row.id);
    if (!previous) return row;
    return {
      ...row,
      onshapeEvidence: previous.onshapeEvidence ?? row.onshapeEvidence,
      acceptanceStatus: previous.acceptanceStatus ?? row.acceptanceStatus,
      notes: previous.notes ?? row.notes,
    };
  });
}

export function buildMatrix(root) {
  const { rows, sha256 } = parseMatrix(root);
  const mergedRows = mergeMutableEvidence(rows, root);
  return {
    schemaVersion: 1,
    kind: 'phase1-onshape-parity-matrix',
    status: 'proposed-planning-only',
    ownerDecision: {
      decision: 'A',
      date: '2026-12-08',
      scope: 'two-ring Phase 1 (P1-A core + P1-B 1C/config)',
      oneToOneOnshape: true,
      freecadRole: 'implementation-reference-only',
    },
    normativeSource:
      'Onshape live 1:1; Onshape Help secondary; FreeCAD not normative',
    freecadBoundary:
      'FreeCAD answers how to implement, not what to build; conflicts resolve to Onshape',
    gate:
      'G0 NO-GO; G1 formal 0/15; G2 not frozen; G3 not started; ' +
      'Stage 1 not started; no release',
    sourceMarkdown: MATRIX_REL,
    sourceSha256: sha256,
    counts: {
      total: mergedRows.length,
      byPrefix: countByPrefix(mergedRows),
      byPhase: countByPhase(mergedRows),
    },
    rows: mergedRows,
  };
}

export function validateMatrix(matrix, source) {
  const errors = [];
  if (matrix.kind !== 'phase1-onshape-parity-matrix') {
    errors.push('kind must be phase1-onshape-parity-matrix');
  }
  if (matrix.status !== 'proposed-planning-only') {
    errors.push('status must be proposed-planning-only');
  }
  if (matrix.ownerDecision?.decision !== 'A') {
    errors.push('ownerDecision.decision must be A');
  }
  if (matrix.ownerDecision?.oneToOneOnshape !== true) {
    errors.push('ownerDecision.oneToOneOnshape must be true');
  }
  if (matrix.ownerDecision?.freecadRole !== 'implementation-reference-only') {
    errors.push('ownerDecision.freecadRole must be implementation-reference-only');
  }
  if (!String(matrix.normativeSource ?? '').includes('Onshape live')) {
    errors.push('normativeSource must name Onshape live');
  }
  if (!String(matrix.gate ?? '').includes('G0 NO-GO')) {
    errors.push('gate must preserve G0 NO-GO');
  }
  if (!Array.isArray(matrix.rows) || matrix.rows.length === 0) {
    errors.push('rows must be a non-empty array');
  }

  const expectedPrefixCounts = {
    'sketch.creation': 21,
    'sketch.edit': 10,
    'sketch.constraints': 18,
    'sketch.dimensions': 10,
    'sketch.diagnostics': 11,
    features: 53,
    featureTree: 12,
    uiFramework: 10,
  };
  for (const [key, expected] of Object.entries(expectedPrefixCounts)) {
    if (matrix.counts?.byPrefix?.[key] !== expected) {
      errors.push(
        `counts.byPrefix.${key} must be ${expected}, got ${matrix.counts?.byPrefix?.[key]}`,
      );
    }
  }

  const seen = new Set();
  for (const row of matrix.rows ?? []) {
    if (seen.has(row.id)) errors.push(`duplicate row id: ${row.id}`);
    seen.add(row.id);
    if (!row.onshapeBenchmark) errors.push(`${row.id}: empty onshapeBenchmark`);
    if (!XJ_STATUS.has(row.xjStatusCode)) {
      errors.push(`${row.id}: invalid xjStatusCode ${row.xjStatusCode}`);
    }
    if (!Array.isArray(row.xjStatusCodes) || row.xjStatusCodes.length === 0) {
      errors.push(`${row.id}: empty xjStatusCodes`);
    } else {
      for (const code of row.xjStatusCodes) {
        if (!XJ_STATUS.has(code)) {
          errors.push(`${row.id}: invalid xjStatusCodes entry ${code}`);
        }
      }
      if (row.xjStatusCodes[0] !== row.xjStatusCode) {
        errors.push(`${row.id}: xjStatusCode must be the first status code`);
      }
    }
    if (!FC_LEVEL.has(row.freecadLevel)) {
      errors.push(`${row.id}: invalid freecadLevel ${row.freecadLevel}`);
    }
    if (!Array.isArray(row.structuralPrerequisites) || row.structuralPrerequisites.length === 0) {
      errors.push(`${row.id}: empty structuralPrerequisites`);
    } else {
      for (const prereq of row.structuralPrerequisites) {
        if (!PREREQS.has(prereq)) {
          errors.push(`${row.id}: invalid prerequisite ${prereq}`);
        }
      }
    }
    if (!Array.isArray(row.evidence) || row.evidence.length === 0) {
      errors.push(`${row.id}: empty evidence`);
    } else {
      for (const evidence of row.evidence) {
        if (!EVIDENCE.has(evidence)) {
          errors.push(`${row.id}: invalid evidence ${evidence}`);
        }
      }
    }
    if (!Array.isArray(row.phases) || row.phases.length === 0) {
      errors.push(`${row.id}: empty phases`);
    } else {
      for (const phase of row.phases) {
        if (!PHASES.has(phase)) errors.push(`${row.id}: invalid phase ${phase}`);
      }
    }
    if (!String(row.normativeSource ?? '').includes('Onshape live')) {
      errors.push(`${row.id}: normativeSource must name Onshape live`);
    }
    if (row.freecadRole !== 'implementation-reference-only') {
      errors.push(`${row.id}: freecadRole must be implementation-reference-only`);
    }
    const evidenceStatuses = new Set([
      'not-collected',
      'captured',
      'reviewed',
      'accepted',
      'blocked-evidence',
      'superseded',
    ]);
    if (!evidenceStatuses.has(row.onshapeEvidence?.status)) {
      errors.push(`${row.id}: invalid onshapeEvidence.status`);
    }
    if (
      ['captured', 'reviewed', 'accepted', 'superseded'].includes(
        row.onshapeEvidence?.status,
      ) &&
      !row.onshapeEvidence?.pointer
    ) {
      errors.push(`${row.id}: onshapeEvidence.pointer required once collected`);
    }
    if (
      ['captured', 'reviewed', 'accepted'].includes(row.onshapeEvidence?.status) &&
      (!Array.isArray(row.onshapeEvidence?.types) ||
        row.onshapeEvidence.types.length === 0)
    ) {
      errors.push(`${row.id}: onshapeEvidence.types required once collected`);
    }
    if (
      row.onshapeEvidence?.status === 'blocked-evidence' &&
      !row.onshapeEvidence?.blockedReason
    ) {
      errors.push(`${row.id}: blocked-evidence requires blockedReason`);
    }
    if (
      row.onshapeEvidence?.status === 'superseded' &&
      !row.onshapeEvidence?.supersededBy
    ) {
      errors.push(`${row.id}: superseded requires supersededBy`);
    }
    if (
      !new Set(['not-started', 'in-progress', 'blocked', 'passed']).has(
        row.acceptanceStatus,
      )
    ) {
      errors.push(`${row.id}: invalid acceptanceStatus ${row.acceptanceStatus}`);
    }
  }

  if (source) {
    const expected = buildMatrix(source);
    if (!matrix.sourceSha256) {
      errors.push('sourceSha256 is missing');
    } else if (matrix.sourceSha256 !== expected.sourceSha256) {
      errors.push('sourceSha256 does not match the markdown; rebuild the JSON');
    }
  }

  return errors;
}
