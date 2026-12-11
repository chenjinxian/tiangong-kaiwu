/**
 * Static task catalog for the Phase 1 execution backlog.
 *
 * This module is planning data only. It does not approve any AIRR/ADR, does not
 * authorize implementation, and does not change any Gate/Stage/release status.
 *
 * The generator (build-phase1-execution-backlog.mjs) combines this catalog with
 * docs/parity/phase1-parity-matrix.json and docs/parity/airr-coverage.json and
 * materializes one matrix-row and one evidence-row task per matrix row.
 */

export const GATE =
  'G0 NO-GO; G1 formal 0/15; G2 not frozen; G3 not started; Stage 1 not started; no release';

export const STATUS_ENUM = Object.freeze([
  'not-started',
  'in-progress',
  'draft',
  'pending-owner',
  'blocked',
  'blocked-evidence',
  'blocked-license',
  'blocked-kernel',
  'decided',
  'accepted-residual',
  'closed',
  'out-of-scope',
  // Terminal state for non-AIRR/ADR tasks; AIRR/ADR must never use it.
  'done',
]);

export const KIND_ENUM = Object.freeze([
  'airr',
  'adr',
  'enabler',
  'matrix-row',
  'evidence-row',
  'kernel-license',
  'test',
  'release',
  'carry-over',
]);

const AIRR_NOTE =
  'Draft / Pending Owner；未签字。不是批准、不是实现授权、不是 Gate/Stage/release 证据。';
const ADR_NOTE = 'DRAFT；未批准。不是实现依据；ADR 通过前不得写产品代码。';

function task(id, kind, title, options = {}) {
  return {
    id,
    kind,
    title,
    source: options.source ?? '',
    phase: options.phase ?? 'P1A',
    wave: options.wave ?? 'W0',
    status: options.status ?? 'not-started',
    blockedBy: options.blockedBy ?? [],
    gate: options.gate ?? GATE,
    ownerType: options.ownerType ?? 'owner-arb',
    notes: options.notes ?? '',
  };
}

// ---------------------------------------------------------------------------
// 35 AIRR tasks (all Draft / Pending Owner; never done)
// ---------------------------------------------------------------------------

export const AIRR_TASKS = Object.freeze([
  task('P1-AIRR-IDENTITY-WIRING', 'airr', 'AIRR-P1A-IDENTITY-WIRING：S1 持久身份产品接线', {
    source: 'docs/architecture/AIRR-P1A-IDENTITY-WIRING-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: [],
    notes: `${AIRR_NOTE} 覆盖 S1-01..S1-06；Region/Topology/Naming/迁移为可选拆分名，由本 AIRR 覆盖。`,
  }),
  task('P1-AIRR-SOLVER-WORKER', 'airr', 'AIRR-P1A-SOLVER-WORKER：solver-neutral worker 与扩展', {
    source: 'docs/architecture/AIRR-P1A-SOLVER-WORKER-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: ['P1-ADR-CONTINUITY-CAPABILITY-GATE'],
    notes: `${AIRR_NOTE} D-2026-12-08-02 只批准 core 端口；drag/inference/诊断/性能扩展仍待批；CONFORMANCE/DIAGNOSTICS/INTERACTION/LICENSE 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。`,
  }),
  task('P1-AIRR-HISTORY-SCHEMA', 'airr', 'AIRR-P1A-HISTORY-SCHEMA：HistoryRow/ports/legacy main', {
    source: 'docs/architecture/AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md',
    phase: 'P1A',
    wave: 'W2',
    status: 'pending-owner',
    blockedBy: [],
    notes: `${AIRR_NOTE} 只覆盖 schema/DTO/read projection；insert/delete/reorder/rollback 等由 S2-03..06 各自 AIRR 实现。`,
  }),
  task('P1-AIRR-PORTS-MULTIOUTPUT', 'airr', 'AIRR-P1A-PORTS-MULTIOUTPUT：feature-owned ports 与多输出切片', {
    source: 'docs/architecture/AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W2',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-HISTORY-SCHEMA'],
    notes: `${AIRR_NOTE} 先做 Split 双侧 / Mirror new-body 两个垂直切片；Pattern/Boolean/Composite 多输出后置。`,
  }),
  task('P1-AIRR-HISTORY-EDIT', 'airr', 'AIRR-P1A-HISTORY-EDIT：任意 insert/delete/reorder/rollback/Final', {
    source: 'docs/architecture/AIRR-P1A-HISTORY-EDIT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W3',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-HISTORY-SCHEMA', 'P1-AIRR-PORTS-MULTIOUTPUT'],
    notes: `${AIRR_NOTE} suppression/fault/preview/undo 组由 S2-04..06 实现。`,
  }),
  task('P1-AIRR-SUPPRESSION-FAULT', 'airr', 'AIRR-P1A-SUPPRESSION-FAULT：抑制级联/fault/pending', {
    source: 'docs/architecture/AIRR-P1A-SUPPRESSION-FAULT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W3',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-HISTORY-SCHEMA'],
    notes: `${AIRR_NOTE} 覆盖 user/cascade suppression、fault/pending、last-healthy 不可消费。`,
  }),
  task('P1-AIRR-PREVIEW-PLAN', 'airr', 'AIRR-P1A-PREVIEW-PLAN：同一 validate→plan、preview 零写', {
    source: 'docs/architecture/AIRR-P1A-PREVIEW-PLAN-2026-12-08.md',
    phase: 'P1A',
    wave: 'W3',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-HISTORY-SCHEMA', 'P1-AIRR-PORTS-MULTIOUTPUT', 'P1-AIRR-HISTORY-EDIT'],
    notes: `${AIRR_NOTE} 覆盖 planDigest、commit stale 拒绝、receipt、冷缓存 fail-closed。`,
  }),
  task('P1-AIRR-UNDO-GROUP', 'airr', 'AIRR-P1A-UNDO-GROUP：一组一 undo/opId/idempotency/receipt', {
    source: 'docs/architecture/AIRR-P1A-UNDO-GROUP-2026-12-08.md',
    phase: 'P1A',
    wave: 'W3',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-HISTORY-SCHEMA', 'P1-AIRR-PREVIEW-PLAN'],
    notes: `${AIRR_NOTE} 覆盖 push 边界、per-user 所有权、CommandJournal 权威。`,
  }),
  task('P1-AIRR-SKETCH-DOMAIN', 'airr', 'AIRR-P1A-SKETCH-DOMAIN：草图域父 AIRR', {
    source: 'docs/architecture/AIRR-P1A-SKETCH-DOMAIN-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-IDENTITY-WIRING', 'P1-AIRR-SOLVER-WORKER'],
    notes: `${AIRR_NOTE} 伞形验收，不重复实现；8 份子 AIRR 逐族实现；W0-A 70 行为门。`,
  }),
  task('P1-AIRR-FEATURE-PLATFORM', 'airr', 'AIRR-P1A-FEATURE-PLATFORM：manifest/paramsVersion/21 类型', {
    source: 'docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md',
    phase: 'P1A',
    wave: 'W3',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-HISTORY-SCHEMA', 'P1-AIRR-PORTS-MULTIOUTPUT'],
    notes: `${AIRR_NOTE} 几何实现归特征族 AIRR；W0-B 特征 live 为门。`,
  }),
  task('P1-AIRR-DATA-MINIMUM', 'airr', 'AIRR-P1A-DATA-MINIMUM：typed tabs/version refs/config 身份', {
    source: 'docs/architecture/AIRR-P1A-DATA-MINIMUM-2026-12-08.md',
    phase: 'P1A',
    wave: 'W4',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-IDENTITY-WIRING'],
    notes: `${AIRR_NOTE} 完整 Configurations/PDM/branch/merge 不在本 AIRR。`,
  }),
  task('P1-AIRR-UI-FRAMEWORK', 'airr', 'AIRR-P1A-UI-FRAMEWORK：命令/表单/选择/树/诊断/错误/i18n', {
    source: 'docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md',
    phase: 'P1A',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: [],
    notes: `${AIRR_NOTE} 每 UI 行 Onshape live 为门；覆盖 F-1 入口框架（D-R10）。`,
  }),
  task('P1-AIRR-EVIDENCE-SCALE', 'airr', 'AIRR-P1A-EVIDENCE-SCALE：W0/真栈/oracle/失败/200-1000/CI', {
    source: 'docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md',
    phase: 'P1A',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: [],
    notes: `${AIRR_NOTE} 证据体系本身不构成功能完成。`,
  }),
  task('P1-AIRR-S4-ENTITIES', 'airr', 'AIRR-P1A-S4-ENTITIES：21 创建实体', {
    source: 'docs/architecture/AIRR-P1A-S4-ENTITIES-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: [
      'P1-AIRR-IDENTITY-WIRING',
      'P1-AIRR-SOLVER-WORKER',
      'P1-ADR-CONIC-SLOT-SCHEMA',
      'P1-ADR-TEXT-GLYPH-PROVIDER',
    ],
    notes: `${AIRR_NOTE} Conic 新 kind、Slot relation、Text in-scope（Batch 1 D-R1/D-R2）；W0-A SK-C01..C21 live 为门。`,
  }),
  task('P1-AIRR-S4-CONSTRAINTS', 'airr', 'AIRR-P1A-S4-CONSTRAINTS：15 约束/推断/Intersection/Quadrant', {
    source: 'docs/architecture/AIRR-P1A-S4-CONSTRAINTS-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: [
      'P1-AIRR-IDENTITY-WIRING',
      'P1-AIRR-SOLVER-WORKER',
      'P1-ADR-INTERSECTION-QUADRANT-CONSTRAINTS',
      'P1-ADR-CONTINUITY-CAPABILITY-GATE',
    ],
    notes: `${AIRR_NOTE} Intersection/Quadrant 新 kind、G2/G3 能力门（Batch 1 D-R11/D-R12）；W0-A SK-K01..K18 live 为门。`,
  }),
  task('P1-AIRR-S4-DIMENSIONS', 'airr', 'AIRR-P1A-S4-DIMENSIONS：10 尺寸子族/驱动从动/单位公差', {
    source: 'docs/architecture/AIRR-P1A-S4-DIMENSIONS-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-IDENTITY-WIRING', 'P1-AIRR-SOLVER-WORKER'],
    notes: `${AIRR_NOTE} auto-driven + 提示/回执（Batch 1 D-R4）；W0-A SK-D01..D10 live 为门。`,
  }),
  task('P1-AIRR-S4-EDIT', 'airr', 'AIRR-P1A-S4-EDIT：10 编辑工具/参数化 relation', {
    source: 'docs/architecture/AIRR-P1A-S4-EDIT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-S4-ENTITIES', 'P1-ADR-SKETCH-EDIT-RELATIONS'],
    notes: `${AIRR_NOTE} relation-owned + 稳定实例 ID + skip（Batch 1 D-R3）；禁止独立副本。`,
  }),
  task('P1-AIRR-S4-DIAGNOSTICS', 'airr', 'AIRR-P1A-S4-DIAGNOSTICS：DOF/管理器/Profile/冲突/拖拽/accept', {
    source: 'docs/architecture/AIRR-P1A-S4-DIAGNOSTICS-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-SOLVER-WORKER', 'P1-AIRR-S4-CONSTRAINTS', 'P1-AIRR-UI-FRAMEWORK'],
    notes: `${AIRR_NOTE} G10/G11 归外部/输出/迁移；W0-A SK-G01..G09 live 为门。`,
  }),
  task('P1-AIRR-S4-EXTERNAL', 'airr', 'AIRR-P1A-S4-EXTERNAL：Use/Intersection/Pierce/externalRefs', {
    source: 'docs/architecture/AIRR-P1A-S4-EXTERNAL-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-IDENTITY-WIRING', 'P1-AIRR-S4-CONSTRAINTS'],
    notes: `${AIRR_NOTE} linked/version 显式后续；Intersection gated、Pierce line/arc only、spline/ellipse fail-closed。`,
  }),
  task('P1-AIRR-S4-OUTPUT', 'airr', 'AIRR-P1A-S4-OUTPUT：SketchOutputRecord 1.0.5/RegionId/下游消费', {
    source: 'docs/architecture/AIRR-P1A-S4-OUTPUT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-S4-ENTITIES', 'P1-AIRR-IDENTITY-WIRING'],
    notes: `${AIRR_NOTE} v2 默认 off；conic/slot/text-glyph/下游 UI 未闭合。`,
  }),
  task('P1-AIRR-S4-MIGRATION', 'airr', 'AIRR-P1A-S4-MIGRATION：v1 双读/legacy snapshot/映射/回滚', {
    source: 'docs/architecture/AIRR-P1A-S4-MIGRATION-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-S4-OUTPUT', 'P1-ADR-CONIC-SLOT-SCHEMA', 'P1-CO-X30'],
    notes: `${AIRR_NOTE} legacy snapshot 保留 + 上限 + 压缩/GC（Batch 1 D-R13）；X-30 recreate-only。`,
  }),
  task('P1-AIRR-F2', 'airr', 'AIRR-P1A-F2-BASIC-SOLIDS：Extrude/Revolve/Sweep/Loft/Thicken/Enclose', {
    source: 'docs/architecture/AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md',
    phase: 'P1A',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: [
      'P1-AIRR-FEATURE-PLATFORM',
      'P1-AIRR-HISTORY-SCHEMA',
      'P1-AIRR-PORTS-MULTIOUTPUT',
      'P1-KL-THICKEN',
      'P1-KL-ENCLOSE',
    ],
    notes: `${AIRR_NOTE} Thicken blocked-license、Enclose 待内核/许可 ADR；W0-B live 为门。`,
  }),
  task('P1-AIRR-F3', 'airr', 'AIRR-P1A-F3-BLEND-DRAFT：Fillet/Face Blend/Chamfer/Draft/Body Draft', {
    source: 'docs/architecture/AIRR-P1A-F3-BLEND-DRAFT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: [
      'P1-AIRR-FEATURE-PLATFORM',
      'P1-AIRR-HISTORY-SCHEMA',
      'P1-AIRR-PORTS-MULTIOUTPUT',
      'P1-KL-FACE-BLEND',
      'P1-KL-BODY-DRAFT',
    ],
    notes: `${AIRR_NOTE} Face Blend/Body Draft 待内核/许可 ADR；W0-B live 为门。`,
  }),
  task('P1-AIRR-F4', 'airr', 'AIRR-P1A-F4-WALL-HOLE-THREAD：Rib/Shell/Hole/External Thread', {
    source: 'docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md',
    phase: 'P1A/P1B',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: [
      'P1-AIRR-FEATURE-PLATFORM',
      'P1-AIRR-HISTORY-SCHEMA',
      'P1-KL-RIB',
      'P1-KL-HOLE-STANDARDS',
      'P1-KL-EXTERNAL-THREAD',
    ],
    notes: `${AIRR_NOTE} Rib/External Thread 待内核/许可 ADR；Hole 钻表/标准孔径/螺纹数据待版本/许可；F-4-04 为 P1B。`,
  }),
  task('P1-AIRR-F5', 'airr', 'AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM：阵列/镜像/布尔/分割/变换', {
    source: 'docs/architecture/AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08.md',
    phase: 'P1A',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: [
      'P1-AIRR-FEATURE-PLATFORM',
      'P1-AIRR-HISTORY-SCHEMA',
      'P1-AIRR-PORTS-MULTIOUTPUT',
      'P1-KL-CURVE-PATTERN',
    ],
    notes: `${AIRR_NOTE} Curve Pattern 待内核/许可 ADR；Split 双侧/Mirror new-body 端口消费 S2-02。`,
  }),
  task('P1-AIRR-F7', 'airr', 'AIRR-P1A-F7-DIRECT-EDIT：Delete Part/Face、Move/Replace/Modify Face', {
    source: 'docs/architecture/AIRR-P1A-F7-DIRECT-EDIT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: [
      'P1-AIRR-FEATURE-PLATFORM',
      'P1-AIRR-IDENTITY-WIRING',
      'P1-KL-DELETE-FACE',
      'P1-KL-REPLACE-MODIFY-FACE',
    ],
    notes: `${AIRR_NOTE} Delete Face 当前 blocked-kernel edge-only；Replace/Modify 待内核/许可 ADR；拓扑引用消费 S1。`,
  }),
  task('P1-AIRR-F8', 'airr', 'AIRR-P1A-F8-CONSTRUCTION-REFERENCE：Plane/Helix/Mate Connector', {
    source: 'docs/architecture/AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08.md',
    phase: 'P1A',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-AIRR-IDENTITY-WIRING', 'P1-KL-SURFACES-CURVES'],
    notes: `${AIRR_NOTE} Plane 仅 offset、Helix/MC 未实现；Assembly mate 不在本 AIRR。`,
  }),
  task('P1-AIRR-F9', 'airr', 'AIRR-P1A-F9-PARAMETRIC-REUSE：Variable/Derived/Query/Composite/Tag', {
    source: 'docs/architecture/AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08.md',
    phase: 'P1A/P1B/P2',
    wave: 'W5',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-AIRR-DATA-MINIMUM'],
    notes: `${AIRR_NOTE} Variable 为 P1A；Derived/Query/Composite/Tag 为 P1B；Add Custom Features 为 P2/out-of-scope。`,
  }),
  task('P1-AIRR-F13-F15', 'airr', 'AIRR-P1A-F13-F15-FEATURE-SEMANTICS：创建/结果/端条件/outputs/状态', {
    source: 'docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md',
    phase: 'P1A',
    wave: 'W3',
    status: 'pending-owner',
    blockedBy: [
      'P1-AIRR-FEATURE-PLATFORM',
      'P1-AIRR-HISTORY-SCHEMA',
      'P1-AIRR-PORTS-MULTIOUTPUT',
      'P1-AIRR-HISTORY-EDIT',
      'P1-AIRR-SUPPRESSION-FAULT',
      'P1-AIRR-UI-FRAMEWORK',
    ],
    notes: `${AIRR_NOTE} 横切语义；消费 S2-02/03/04/06，不重复实现。`,
  }),
  task('P1-AIRR-F6', 'airr', 'AIRR-P1B-F6-WRAP-EMBOSS-DECAL：Wrap/Emboss/Decal', {
    source: 'docs/architecture/AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08.md',
    phase: 'P1B',
    wave: 'W7',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-KL-SURFACES-CURVES', 'P1-KL-DECAL-DISPLAY'],
    notes: `${AIRR_NOTE} 三行均为 P1B；Emboss Help 缺页须先采 live；Decal 非几何且需显示管线 ADR。`,
  }),
  task('P1-AIRR-F10', 'airr', 'AIRR-P1B-F10-SURFACES-CURVES：Surface 7 + Curve 11', {
    source: 'docs/architecture/AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md',
    phase: 'P1B',
    wave: 'W7',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-KL-SURFACES-CURVES'],
    notes: `${AIRR_NOTE} 曲面/曲线内核/连续性/偏差待 ADR/spike。`,
  }),
  task('P1-AIRR-F11', 'airr', 'AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB：钣金/框架/Flex PCB', {
    source: 'docs/architecture/AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08.md',
    phase: 'P1B',
    wave: 'W7',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-KL-SHEETMETAL-FRAMES'],
    notes: `${AIRR_NOTE} 钣金/框架/Flex PCB 内核/许可/标准库待 ADR/spike。`,
  }),
  task('P1-AIRR-F12', 'airr', 'AIRR-P1B-F12-MBD-MATERIALS-TABLES：MBD/材料/外观/表格', {
    source: 'docs/architecture/AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08.md',
    phase: 'P1B',
    wave: 'W7',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-KL-MBD-STEP'],
    notes: `${AIRR_NOTE} STEP 导出 blocked-license fail-closed；Custom Tables 为 P2 依赖。`,
  }),
  task('P1-AIRR-F16', 'airr', 'AIRR-P1B-F16-CONFIGURATIONS：Part Studio/Variable Studio 配置', {
    source: 'docs/architecture/AIRR-P1B-F16-CONFIGURATIONS-2026-12-08.md',
    phase: 'P1B',
    wave: 'W7',
    status: 'pending-owner',
    blockedBy: ['P1-AIRR-DATA-MINIMUM', 'P1-AIRR-FEATURE-PLATFORM'],
    notes: `${AIRR_NOTE} Assembly 配置归装配域、FeatureScript 配置归 P2。`,
  }),
  task('P1-AIRR-F17', 'airr', 'AIRR-P2-F17-FEATURESCRIPT-BOUNDARY：FeatureScript/Custom Features 边界', {
    source: 'docs/architecture/AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08.md',
    phase: 'P2',
    wave: 'W7',
    status: 'pending-owner',
    blockedBy: [],
    notes: `${AIRR_NOTE} Batch 0 D-R9 确认 P2/out-of-scope；不实现、不占位；重启需独立 ADR/安全/Legal/沙箱评审。`,
  }),
]);

// ---------------------------------------------------------------------------
// 5 drafted ADRs (all DRAFT; never done)
// ---------------------------------------------------------------------------

export const ADR_TASKS = Object.freeze([
  task('P1-ADR-TEXT-GLYPH-PROVIDER', 'adr', 'ADR-P1A-TEXT-GLYPH-PROVIDER：server-side glyph/font provider', {
    source: 'docs/architecture/ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'draft',
    blockedBy: [],
    ownerType: 'architecture/legal',
    notes: `${ADR_NOTE} 解析器/字体资产/用户导入/CJK/许可待定；未批准不引入依赖、不实现 Text。`,
  }),
  task('P1-ADR-SKETCH-EDIT-RELATIONS', 'adr', 'ADR-P1A-SKETCH-EDIT-RELATIONS：relation-owned 编辑实体', {
    source: 'docs/architecture/ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W2',
    status: 'draft',
    blockedBy: [],
    ownerType: 'architecture/sketch',
    notes: `${ADR_NOTE} 生成实体/稳定实例 ID/regeneration/Region/undo；旧副本只读不自动转换。`,
  }),
  task('P1-ADR-CONIC-SLOT-SCHEMA', 'adr', 'ADR-P1A-CONIC-SLOT-SCHEMA：Conic 新 kind / Slot relation schema', {
    source: 'docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W2',
    status: 'draft',
    blockedBy: [],
    ownerType: 'architecture/sketch',
    notes: `${ADR_NOTE} rho 分类/Region；Slot width/cap/多链/branch；v1 slotWidth 只读；schema 草案非冻结。`,
  }),
  task('P1-ADR-INTERSECTION-QUADRANT-CONSTRAINTS', 'adr', 'ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS：两新约束 kind', {
    source: 'docs/architecture/ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W2',
    status: 'draft',
    blockedBy: [],
    ownerType: 'architecture/sketch-solver',
    notes: `${ADR_NOTE} 绑定/provenance/catalog 16→18/开放闭合/失败；schema 草案非冻结。`,
  }),
  task('P1-ADR-CONTINUITY-CAPABILITY-GATE', 'adr', 'ADR-P1A-CONTINUITY-CAPABILITY-GATE：G1 现在、G2/G3 能力门', {
    source: 'docs/architecture/ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md',
    phase: 'P1A',
    wave: 'W1',
    status: 'draft',
    blockedBy: [],
    ownerType: 'architecture/solver',
    notes: `${ADR_NOTE} G2/G3 需 conformance 门；未通过保持 gated；sketch/continuity-unsupported fail-closed。`,
  }),
]);

// ---------------------------------------------------------------------------
// S1–S8 work packages (ENABLERS-BACKLOG)
// ---------------------------------------------------------------------------

export const ENABLER_TASKS = Object.freeze([
  // S1 identity
  task('P1-EN-S1-01', 'enabler', 'S1-01 草图实体/顶点/约束/尺寸持久 ID 产品接线', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S1',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked',
    blockedBy: ['P1-AIRR-IDENTITY-WIRING'],
    ownerType: 'platform/sketch',
    notes:
      'AIRR 未批准；不得写产品代码。REGION-LIFECYCLE/TOPOLOGYREF/NAMING-LIFECYCLE/IDENTITY-MIGRATION 子 AIRR 名称为可选拆分（父 AIRR 已覆盖），需先补 AIRR 或由父 AIRR 明确覆盖。',
  }),
  task('P1-EN-S1-02', 'enabler', 'S1-02 RegionRef/签名/RegionId + tombstone/split/merge lineage', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S1',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked',
    blockedBy: ['P1-EN-S1-01', 'P1-AIRR-IDENTITY-WIRING', 'P1-AIRR-S4-OUTPUT'],
    ownerType: 'platform/sketch',
    notes: '依赖 S1-01；面积翻转/split/merge/删除/冷开 0 silent retarget；子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。',
  }),
  task('P1-EN-S1-03', 'enabler', 'S1-03 TopologyRef body/face/edge/vertex/workspace/validity', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S1',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked',
    blockedBy: ['P1-EN-S1-01', 'P1-AIRR-IDENTITY-WIRING'],
    ownerType: 'platform',
    notes: '0/>1 fail-closed、跨 body/workspace、stale pin；子 AIRR 名称为可选拆分（父 AIRR 已覆盖）；X-33 为 interim。',
  }),
  task('P1-EN-S1-04', 'enabler', 'S1-04 Naming 生命周期/retire/split/merge/幂等/审计', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S1',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked',
    blockedBy: ['P1-EN-S1-01', 'P1-EN-S1-02', 'P1-EN-S1-03', 'P1-AIRR-IDENTITY-WIRING'],
    ownerType: 'platform',
    notes: '删除退役、重复分配 0、审计可查；子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。',
  }),
  task('P1-EN-S1-05', 'enabler', 'S1-05 迁移/dual-read/旧 fixture/回滚', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S1',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked',
    blockedBy: ['P1-EN-S1-04', 'P1-AIRR-IDENTITY-WIRING', 'P1-CO-X30'],
    ownerType: 'platform/data',
    notes: '旧 fixture、unknown version 拒绝、回滚；子 AIRR 名称为可选拆分（父 AIRR 已覆盖）；X-30 recreate-only。',
  }),
  task('P1-EN-S1-06', 'enabler', 'S1-06 产品启用/配对发布/UI 只读门', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S1',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked',
    blockedBy: ['P1-EN-S1-05', 'P1-REL-PAIRED-RELEASE'],
    ownerType: 'platform/release',
    notes: '真栈 + 冷开 + push；无 legacy 回退；未批准前保持 v2 默认 off。',
  }),

  // S2 history/ports
  task('P1-EN-S2-01', 'enabler', 'S2-01 History row/tree schema（rowKind/historyPosition/treeIndex/status/inputs/outputs）', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S2',
    phase: 'P1A',
    wave: 'W2',
    status: 'blocked',
    blockedBy: ['P1-AIRR-HISTORY-SCHEMA', 'P1-EN-S1-01'],
    ownerType: 'platform',
    notes: '若改 BIS 需 schema ADR；旧数据合成 legacy main。',
  }),
  task('P1-EN-S2-02', 'enabler', 'S2-02 Ports/多输出/输入绑定/port pin', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S2',
    phase: 'P1A',
    wave: 'W2',
    status: 'blocked',
    blockedBy: ['P1-AIRR-PORTS-MULTIOUTPUT', 'P1-EN-S2-01'],
    ownerType: 'platform',
    notes: 'Split 双端口/Mirror new-body 下游消费；每端口单生产者。',
  }),
  task('P1-EN-S2-03', 'enabler', 'S2-03 任意 insert/delete/reorder/rollback/Final/paused', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S2',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: ['P1-AIRR-HISTORY-EDIT', 'P1-EN-S2-01', 'P1-EN-S2-02'],
    ownerType: 'platform',
    notes: '依赖守卫、中间编辑/回滚/重排 e2e。',
  }),
  task('P1-EN-S2-04', 'enabler', 'S2-04 Suppression 级联/fault/last-healthy 不可消费', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S2',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-SUPPRESSION-FAULT', 'P1-EN-S2-01'],
    ownerType: 'platform',
    notes: '级联抑制/恢复、fault 持久、下游重算。',
  }),
  task('P1-EN-S2-05', 'enabler', 'S2-05 Preview/commit 同一 plan/digest；零副作用', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S2',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-PREVIEW-PLAN', 'P1-EN-S2-01', 'P1-EN-S2-02'],
    ownerType: 'platform',
    notes: 'preview 零写；commit 同 digest；失败 receipt；冷缓存 fail-closed。',
  }),
  task('P1-EN-S2-06', 'enabler', 'S2-06 操作组/undo/opId/idempotency/receipt', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S2',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: [
      'P1-AIRR-UNDO-GROUP',
      'P1-EN-S2-01',
      'P1-EN-S2-02',
      'P1-EN-S2-03',
      'P1-EN-S2-04',
      'P1-EN-S2-05',
      'P1-CO-X05',
    ],
    ownerType: 'platform',
    notes: '一组=一次 undo；重试不重复；push 边界；X-05 非可逆 op 仍未关闭。',
  }),
  task('P1-EN-S2-07', 'enabler', 'S2-07 Pattern/mirror 源边/结构键；隐藏 cache 读清除', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S2',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: ['P1-AIRR-HISTORY-EDIT', 'P1-EN-S2-02', 'P1-EN-S2-03'],
    ownerType: 'platform',
    notes: '源变更 dirty 正确；跨 scope fail-closed。',
  }),
  task('P1-EN-S2-08', 'enabler', 'S2-08 多 body/merge scope/consumed 语义', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S2',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: ['P1-AIRR-PORTS-MULTIOUTPUT', 'P1-EN-S2-02'],
    ownerType: 'platform',
    notes: '多目标/多输出真实消费；单生产者。',
  }),

  // S3 solver
  task('P1-EN-S3-01', 'enabler', 'S3-01 Solver worker 产品化：envelope/base pins/事务边界/pool/deadline/cancel', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S3',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked',
    blockedBy: ['P1-AIRR-SOLVER-WORKER', 'P1-KL-SOLVER-LICENSE'],
    ownerType: 'solver/platform',
    notes: 'failed/over 零写；under outputEligible=false；worker 真栈。',
  }),
  task('P1-EN-S3-02', 'enabler', 'S3-02 Solver conformance：13/21 实体、15 约束、9 尺寸、黄金向量、双跑', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S3',
    phase: 'P1A',
    wave: 'W2',
    status: 'blocked',
    blockedBy: ['P1-AIRR-SOLVER-WORKER', 'P1-ADR-CONTINUITY-CAPABILITY-GATE', 'P1-EN-S3-01'],
    ownerType: 'solver/qa',
    notes: '代表子集双跑；solved+DOF0；solvedHash；CONFORMANCE 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。',
  }),
  task('P1-EN-S3-03', 'enabler', 'S3-03 诊断：DOF/冲突/冗余/部分冗余/畸形 + messages/UI', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S3',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-SOLVER-WORKER', 'P1-AIRR-S4-DIAGNOSTICS', 'P1-EN-S3-01'],
    ownerType: 'solver/ui',
    notes: '诊断 e2e；UI 与求解一致；DIAGNOSTICS 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。',
  }),
  task('P1-EN-S3-04', 'enabler', 'S3-04 交互：drag frames/inference/auto constraints/accept-as-driven', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S3',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: [
      'P1-AIRR-SOLVER-WORKER',
      'P1-AIRR-S4-DIAGNOSTICS',
      'P1-EN-S3-01',
      'P1-EN-S3-02',
    ],
    ownerType: 'solver/ui',
    notes: 'Onshape 1:1 证据；拖拽/推断/accept e2e；SKETCH-INTERACTION 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。',
  }),
  task('P1-EN-S3-05', 'enabler', 'S3-05 许可/artifact：GPL plugin、纯 SaaS、SBOM、法务、on-prem 排除', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S3',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked-license',
    blockedBy: ['P1-KL-SOLVER-LICENSE', 'P1-AIRR-SOLVER-WORKER'],
    ownerType: 'legal/release',
    notes: 'Legal/SBOM/artifact provenance；无 GPL 进客户端；SOLVER-LICENSE 子 AIRR 名称为可选拆分（父 AIRR 已覆盖）。',
  }),
  task('P1-EN-S3-06', 'enabler', 'S3-06 性能/配额：大草图 p50/p95、超时/内存/迭代上限', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S3',
    phase: 'P1A',
    wave: 'W2',
    status: 'blocked',
    blockedBy: ['P1-AIRR-SOLVER-WORKER', 'P1-EN-S3-01', 'P1-EN-S3-02'],
    ownerType: 'solver/qa',
    notes: 'E6；超限 fail-closed；事件循环不阻塞。',
  }),

  // S4 sketch domain
  task('P1-EN-S4-00', 'enabler', 'S4.0 草图域父契约/全家族验收', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W1',
    status: 'blocked',
    blockedBy: ['P1-AIRR-SKETCH-DOMAIN', 'P1-AIRR-IDENTITY-WIRING', 'P1-AIRR-SOLVER-WORKER'],
    ownerType: 'sketch',
    notes: '伞形验收；21 实体/10 编辑/15+3 约束/9 尺寸/诊断/外部/输出/迁移。',
  }),
  task('P1-EN-S4-01', 'enabler', 'S4.1 草图 21 创建实体全家族', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W2',
    status: 'blocked',
    blockedBy: [
      'P1-AIRR-S4-ENTITIES',
      'P1-EN-S4-00',
      'P1-ADR-CONIC-SLOT-SCHEMA',
      'P1-ADR-TEXT-GLYPH-PROVIDER',
    ],
    ownerType: 'sketch',
    notes: '含 Conic/Slot/Text；W0-A SK-C01..C21 accepted 为门；未批准不实现。',
  }),
  task('P1-EN-S4-02', 'enabler', 'S4.2 草图 10 编辑工具（relation-owned 阵列/镜像/变换）', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: ['P1-AIRR-S4-EDIT', 'P1-EN-S4-00', 'P1-ADR-SKETCH-EDIT-RELATIONS'],
    ownerType: 'sketch',
    notes: '禁止独立副本；W0-A SK-E01..E10 accepted 为门。',
  }),
  task('P1-EN-S4-03', 'enabler', 'S4.3 草图 15 手动约束 + 自动推断 + Intersection/Quadrant', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: [
      'P1-AIRR-S4-CONSTRAINTS',
      'P1-EN-S4-00',
      'P1-ADR-INTERSECTION-QUADRANT-CONSTRAINTS',
      'P1-ADR-CONTINUITY-CAPABILITY-GATE',
    ],
    ownerType: 'sketch/solver',
    notes: 'G2/G3 能力门；W0-A SK-K01..K18 accepted 为门。',
  }),
  task('P1-EN-S4-04', 'enabler', 'S4.4 草图 9 尺寸类 + 驱动/从动 + 单位/公差/表达式', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: ['P1-AIRR-S4-DIMENSIONS', 'P1-EN-S4-00'],
    ownerType: 'sketch',
    notes: 'auto-driven + 提示/回执；W0-A SK-D01..D10 accepted 为门。',
  }),
  task('P1-EN-S4-05', 'enabler', 'S4.5 草图诊断/约束管理器/Profile inspector/拖拽/accept-as-driven', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-S4-DIAGNOSTICS', 'P1-EN-S4-00', 'P1-EN-S3-03'],
    ownerType: 'sketch/ui',
    notes: 'W0-A SK-G01..G09 accepted 为门；诊断 UI 与求解一致。',
  }),
  task('P1-EN-S4-06', 'enabler', 'S4.6 草图外部引用/投影/Use/Intersection/Pierce', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-S4-EXTERNAL', 'P1-EN-S1-01', 'P1-EN-S4-00'],
    ownerType: 'sketch',
    notes: 'linked/version 显式后续；Pierce line/arc only；spline/ellipse fail-closed。',
  }),
  task('P1-EN-S4-07', 'enabler', 'S4.7 草图输出/SketchOutputRecord 1.0.5/RegionId/下游消费', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-S4-OUTPUT', 'P1-EN-S4-00', 'P1-ADR-CONIC-SLOT-SCHEMA'],
    ownerType: 'sketch/backend',
    notes: 'conic/slot/text eligibility；v2 默认 off；下游消费门。',
  }),
  task('P1-EN-S4-08', 'enabler', 'S4.8 草图迁移/v1 双读/legacy snapshot/回滚', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S4',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-S4-MIGRATION', 'P1-EN-S4-00', 'P1-EN-S4-07', 'P1-CO-X30'],
    ownerType: 'backend/data',
    notes: '分类器/旧 fixture/报告未完成；X-30 recreate-only；snapshot 保留上限+GC。',
  }),

  // S5 feature platform
  task('P1-EN-S5-01', 'enabler', 'S5-01 Feature Manifest/paramsVersion/FeatureDefinition/OpDefinition', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S5',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-EN-S2-01'],
    ownerType: 'platform',
    notes: '单一清单生成类型/校验/表单/DSL/AI spec；manifest/schema/CCB。',
  }),
  task('P1-EN-S5-02', 'enabler', 'S5-02 21+ FeatureType/显式 output ports/1C 登记', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S5',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-EN-S5-01'],
    ownerType: 'platform',
    notes: '不新增 FeatureType 直到 manifest/paramsVersion 就绪。',
  }),
  task('P1-EN-S5-03', 'enabler', 'S5-03 特征 schema/迁移/旧 fixture/回滚', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S5',
    phase: 'P1A',
    wave: 'W3',
    status: 'blocked',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-EN-S5-01', 'P1-CO-X30'],
    ownerType: 'platform/data',
    notes: 'schema 变更=版本化+迁移+旧库 fixture+回滚。',
  }),

  // S6 data minimum
  task('P1-EN-S6-01', 'enabler', 'S6-01 typed tabs/version refs/config 身份', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S6',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-DATA-MINIMUM', 'P1-EN-S1-03'],
    ownerType: 'platform/data',
    notes: 'Document/Version/NamedVersion/Reference 目标；不做 Configurations UI 前的数据门。',
  }),
  task('P1-EN-S6-02', 'enabler', 'S6-02 Reference/Where Used 预留 + 旧数据迁移', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S6',
    phase: 'P1A',
    wave: 'W4',
    status: 'blocked',
    blockedBy: ['P1-AIRR-DATA-MINIMUM', 'P1-EN-S6-01', 'P1-CO-X30'],
    ownerType: 'platform/data',
    notes: '完整 Configurations/PDM/branch/merge 不在本 AIRR。',
  }),

  // S7 UI framework
  task('P1-EN-S7-01', 'enabler', 'S7-01 命令/表单/选择/预览框架', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S7',
    phase: 'P1A',
    wave: 'W5',
    status: 'blocked',
    blockedBy: ['P1-AIRR-UI-FRAMEWORK'],
    ownerType: 'ui',
    notes: '标准工具基类/EditTools/事务；每 UI 行 Onshape live 为门。',
  }),
  task('P1-EN-S7-02', 'enabler', 'S7-02 特征树/草图诊断三面板/树交互', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S7',
    phase: 'P1A',
    wave: 'W5',
    status: 'blocked',
    blockedBy: ['P1-AIRR-UI-FRAMEWORK', 'P1-EN-S2-01', 'P1-EN-S4-05'],
    ownerType: 'ui',
    notes: 'insert/delete/reorder/rollback/suppress 的树状态与诊断。',
  }),
  task('P1-EN-S7-03', 'enabler', 'S7-03 特征对话框全选项/默认值 1:1', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S7',
    phase: 'P1A',
    wave: 'W6',
    status: 'blocked',
    blockedBy: ['P1-AIRR-UI-FRAMEWORK', 'P1-EN-S7-01'],
    ownerType: 'ui',
    notes: '字段顺序/默认值/单位/禁用态/HITL 以 Onshape live 为准。',
  }),
  task('P1-EN-S7-04', 'enabler', 'S7-04 预览/HITL/失败恢复/错误/i18n', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S7',
    phase: 'P1A',
    wave: 'W6',
    status: 'blocked',
    blockedBy: ['P1-AIRR-UI-FRAMEWORK', 'P1-EN-S7-01', 'P1-EN-S2-05'],
    ownerType: 'ui',
    notes: 'preview 零写、失败恢复、HITL、文案；不得假成功。',
  }),
  task('P1-EN-S7-05', 'enabler', 'S7-05 Onshape 1:1 视觉基线/回归', {
    source: 'docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md#S7-09',
    phase: 'P1A',
    wave: 'W6',
    status: 'blocked',
    blockedBy: ['P1-AIRR-UI-FRAMEWORK', 'P1-CO-VISUAL'],
    ownerType: 'ui/qa',
    notes: '旧视觉钉版存在但不等于 Phase 1 1:1；需按 Onshape live 重建基线。',
  }),

  // S8 evidence/scale
  task('P1-EN-S8-01', 'enabler', 'S8-01 W0-A/W0-B/W0-C live 证据管线与脱敏指针', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S8',
    phase: 'P1A',
    wave: 'W0',
    status: 'in-progress',
    blockedBy: ['P1-AIRR-EVIDENCE-SCALE'],
    ownerType: 'evidence',
    notes: '当前 reviewed=5、not-collected=140、accepted=0；只更新脱敏状态/指针。',
  }),
  task('P1-EN-S8-02', 'enabler', 'S8-02 真栈/几何 oracle/失败/冷开证据体系', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S8',
    phase: 'P1A',
    wave: 'W6',
    status: 'blocked',
    blockedBy: ['P1-AIRR-EVIDENCE-SCALE', 'P1-EN-S8-01'],
    ownerType: 'qa/evidence',
    notes: 'E0–E5；无 accepted 证据不得标 F。',
  }),
  task('P1-EN-S8-03', 'enabler', 'S8-03 规模证据：200/1000 特征基线', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S8',
    phase: 'P1A',
    wave: 'W6',
    status: 'blocked',
    blockedBy: ['P1-EN-S8-02'],
    ownerType: 'qa',
    notes: '性能数值未采集；不得编造基线。',
  }),
  task('P1-EN-S8-04', 'enabler', 'S8-04 CI/证据治理/freeze/bundle', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S8',
    phase: 'P1A',
    wave: 'W6',
    status: 'blocked',
    blockedBy: ['P1-EN-S8-01', 'P1-CO-X09', 'P1-REL-FREEZE-BUNDLE'],
    ownerType: 'platform/ci',
    notes: '托管 native CI 仍缺（X-09）；evidence 不得替代功能证据。',
  }),
]);

// ---------------------------------------------------------------------------
// F-2..F-17 feature-family work packages
// ---------------------------------------------------------------------------

export const FEATURE_FAMILY_TASKS = Object.freeze([
  task('P1-EN-F2', 'enabler', 'F-2 基础造体：Extrude/Revolve/Sweep/Loft/Thicken/Enclose', {
    source: 'docs/architecture/AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md',
    phase: 'P1A', wave: 'W5', status: 'blocked',
    blockedBy: ['P1-AIRR-F2', 'P1-EN-S5-01', 'P1-KL-THICKEN', 'P1-KL-ENCLOSE'],
    ownerType: 'feature',
    notes: 'W0-B F-2-01..F-2-06 accepted 为门；Thicken blocked-license、Enclose 待 ADR。',
  }),
  task('P1-EN-F3', 'enabler', 'F-3 Blend/Draft：Fillet/Face Blend/Chamfer/Draft/Body Draft', {
    source: 'docs/architecture/AIRR-P1A-F3-BLEND-DRAFT-2026-12-08.md',
    phase: 'P1A', wave: 'W5', status: 'blocked',
    blockedBy: ['P1-AIRR-F3', 'P1-EN-S5-01', 'P1-KL-FACE-BLEND', 'P1-KL-BODY-DRAFT'],
    ownerType: 'feature',
    notes: 'W0-B F-3-01..F-3-05 accepted 为门；Face Blend/Body Draft 待内核/许可 ADR。',
  }),
  task('P1-EN-F4', 'enabler', 'F-4 壁/孔/螺纹：Rib/Shell/Hole/External Thread', {
    source: 'docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md',
    phase: 'P1A/P1B', wave: 'W5', status: 'blocked',
    blockedBy: ['P1-AIRR-F4', 'P1-EN-S5-01', 'P1-KL-RIB', 'P1-KL-HOLE-STANDARDS', 'P1-KL-EXTERNAL-THREAD'],
    ownerType: 'feature',
    notes: 'Rib/Thread 待 ADR；Hole 标准表待版本/许可；F-4-04 为 P1B。',
  }),
  task('P1-EN-F5', 'enabler', 'F-5 Pattern/Mirror/Boolean/Split/Transform', {
    source: 'docs/architecture/AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08.md',
    phase: 'P1A', wave: 'W5', status: 'blocked',
    blockedBy: ['P1-AIRR-F5', 'P1-EN-S5-01', 'P1-EN-S2-02', 'P1-KL-CURVE-PATTERN'],
    ownerType: 'feature',
    notes: 'W0-B F-5-01..F-5-07 accepted 为门；Curve Pattern 待 ADR；Split 端口消费 S2-02。',
  }),
  task('P1-EN-F6', 'enabler', 'F-6 Wrap/Emboss/Decal（P1B）', {
    source: 'docs/architecture/AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08.md',
    phase: 'P1B', wave: 'W7', status: 'blocked',
    blockedBy: ['P1-AIRR-F6', 'P1-EN-S5-01', 'P1-KL-SURFACES-CURVES', 'P1-KL-DECAL-DISPLAY'],
    ownerType: 'feature',
    notes: '三行均为 P1B；Emboss 必须 live 采集；Decal 非几何需显示管线 ADR。',
  }),
  task('P1-EN-F7', 'enabler', 'F-7 直接编辑：Delete Part/Face、Move/Replace/Modify Face', {
    source: 'docs/architecture/AIRR-P1A-F7-DIRECT-EDIT-2026-12-08.md',
    phase: 'P1A', wave: 'W5', status: 'blocked',
    blockedBy: ['P1-AIRR-F7', 'P1-EN-S1-01', 'P1-KL-DELETE-FACE', 'P1-KL-REPLACE-MODIFY-FACE'],
    ownerType: 'feature',
    notes: 'W0-B F-7-01..F-7-05 accepted 为门；Delete Face blocked-kernel。',
  }),
  task('P1-EN-F8', 'enabler', 'F-8 构造/参考：Plane/Helix/Mate Connector', {
    source: 'docs/architecture/AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08.md',
    phase: 'P1A', wave: 'W5', status: 'blocked',
    blockedBy: ['P1-AIRR-F8', 'P1-EN-S1-01', 'P1-KL-SURFACES-CURVES'],
    ownerType: 'feature',
    notes: 'W0-B F-8-01..F-8-03 accepted 为门；Helix/MC 未实现。',
  }),
  task('P1-EN-F9', 'enabler', 'F-9 参数化复用：Variable/Derived/Query/Composite/Tag', {
    source: 'docs/architecture/AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08.md',
    phase: 'P1A/P1B/P2', wave: 'W5', status: 'blocked',
    blockedBy: ['P1-AIRR-F9', 'P1-EN-S5-01', 'P1-EN-S6-01'],
    ownerType: 'feature/data',
    notes: 'Variable P1A；Derived/Query/Composite/Tag P1B；Custom P2/out-of-scope。',
  }),
  task('P1-EN-F10', 'enabler', 'F-10 曲面 7 工具/曲线 11 工具（P1B）', {
    source: 'docs/architecture/AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md',
    phase: 'P1B', wave: 'W7', status: 'blocked-kernel',
    blockedBy: ['P1-AIRR-F10', 'P1-EN-S5-01', 'P1-KL-SURFACES-CURVES'],
    ownerType: 'feature/kernel',
    notes: '曲面/曲线内核/连续性/偏差待 ADR/spike。',
  }),
  task('P1-EN-F11', 'enabler', 'F-11 钣金/框架/Flex PCB（P1B）', {
    source: 'docs/architecture/AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08.md',
    phase: 'P1B', wave: 'W7', status: 'blocked-kernel',
    blockedBy: ['P1-AIRR-F11', 'P1-EN-S5-01', 'P1-KL-SHEETMETAL-FRAMES'],
    ownerType: 'feature/kernel',
    notes: '钣金/展开/标准库/许可待 ADR/spike。',
  }),
  task('P1-EN-F12', 'enabler', 'F-12 MBD/材料/外观/表格（P1B）', {
    source: 'docs/architecture/AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08.md',
    phase: 'P1B', wave: 'W7', status: 'blocked-license',
    blockedBy: ['P1-AIRR-F12', 'P1-EN-S5-01', 'P1-KL-MBD-STEP'],
    ownerType: 'feature/legal',
    notes: 'STEP blocked-license fail-closed；Custom Tables P2。',
  }),
  task('P1-EN-F13', 'enabler', 'F-13 特征创建/结果/端条件矩阵', {
    source: 'docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: ['P1-AIRR-F13-F15', 'P1-EN-S5-01', 'P1-EN-S2-02'],
    ownerType: 'feature/platform',
    notes: 'W0-B F-13-01 accepted 为门；消费 S2 ports/history。',
  }),
  task('P1-EN-F14', 'enabler', 'F-14 Outputs/ports/多输出/多 body/merge scope', {
    source: 'docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: ['P1-AIRR-F13-F15', 'P1-AIRR-PORTS-MULTIOUTPUT', 'P1-EN-S2-02', 'P1-EN-S2-08'],
    ownerType: 'feature/platform',
    notes: 'W0-B F-14-01 accepted 为门；每端口单生产者。',
  }),
  task('P1-EN-F15', 'enabler', 'F-15 特征状态/重建/回滚/抑制', {
    source: 'docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: ['P1-AIRR-F13-F15', 'P1-AIRR-HISTORY-EDIT', 'P1-AIRR-SUPPRESSION-FAULT', 'P1-EN-S2-03', 'P1-EN-S2-04'],
    ownerType: 'feature/platform',
    notes: 'W0-B F-15-01 accepted 为门；fault/pending/last-healthy 不可消费。',
  }),
  task('P1-EN-F16', 'enabler', 'F-16 Configurations（P1B）', {
    source: 'docs/architecture/AIRR-P1B-F16-CONFIGURATIONS-2026-12-08.md',
    phase: 'P1B', wave: 'W7', status: 'blocked',
    blockedBy: ['P1-AIRR-F16', 'P1-EN-S6-01', 'P1-EN-S5-01'],
    ownerType: 'feature/data',
    notes: 'Part Studio/Variable Studio 配置；Assembly 配置另域。',
  }),
  task('P1-EN-F17', 'enabler', 'F-17 Custom Features/FeatureScript 边界（P2/out-of-scope）', {
    source: 'docs/architecture/AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08.md',
    phase: 'P2', wave: 'W7', status: 'out-of-scope',
    blockedBy: [],
    ownerType: 'owner-arb',
    notes: 'Batch 0 D-R9 确认 P2/out-of-scope；不实现、不占位；未知自定义特征/表 fail-closed。',
  }),
]);

// ---------------------------------------------------------------------------
// Kernel / license / standard-library / font ADR tasks
// ---------------------------------------------------------------------------

export const KERNEL_LICENSE_TASKS = Object.freeze([
  task('P1-KL-THICKEN', 'kernel-license', 'Thicken/ThickenSheet blocked-license ADR 与 Legal 裁决', {
    source: 'docs/architecture/AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md; docs/architecture/EXCEPTIONS.md X-07',
    phase: 'P1A', wave: 'W3', status: 'blocked-license',
    blockedBy: [], ownerType: 'legal/kernel',
    notes: 'P0-09：ACIS ThickenSheet 未授权；public 入口 fail-closed；未 Legal/ADR 前不得接线。',
  }),
  task('P1-KL-ENCLOSE', 'kernel-license', 'Enclose 内核/许可 ADR', {
    source: 'docs/architecture/AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md',
    phase: 'P1A', wave: 'W3', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel/legal',
    notes: 'FreeCAD 无等价；需 TrueForm/ACIS 能力与许可裁决。',
  }),
  task('P1-KL-FACE-BLEND', 'kernel-license', 'Face Blend 内核/许可 ADR', {
    source: 'docs/architecture/AIRR-P1A-F3-BLEND-DRAFT-2026-12-08.md',
    phase: 'P1A', wave: 'W3', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel/legal',
    notes: 'Rolling ball/Swept profile/hold lines 等；FreeCAD 无等价。',
  }),
  task('P1-KL-BODY-DRAFT', 'kernel-license', 'Body Draft 内核/许可 ADR', {
    source: 'docs/architecture/AIRR-P1A-F3-BLEND-DRAFT-2026-12-08.md',
    phase: 'P1A', wave: 'W3', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel/legal',
    notes: '整体拔模/中性面/等倾线；FreeCAD 无等价。',
  }),
  task('P1-KL-RIB', 'kernel-license', 'Rib 内核/许可 ADR', {
    source: 'docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md',
    phase: 'P1A', wave: 'W4', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel/legal',
    notes: 'Normal/Parallel/厚度/Draft/Extend/Merge ribs；FreeCAD 无等价。',
  }),
  task('P1-KL-EXTERNAL-THREAD', 'kernel-license', 'External Thread 内核/许可 ADR（P1B）', {
    source: 'docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md',
    phase: 'P1B', wave: 'W7', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel/legal',
    notes: 'ANSI/ISO 尺寸/TPI/Pitch/装饰螺纹；标准数据/内核能力待裁决。',
  }),
  task('P1-KL-DELETE-FACE', 'kernel-license', 'Delete Face（Heal/Cap/Leave open）内核 ADR', {
    source: 'docs/architecture/AIRR-P1A-F7-DIRECT-EDIT-2026-12-08.md',
    phase: 'P1A', wave: 'W4', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel',
    notes: '当前 blocked-kernel edge-only；Heal/Cap 需内核能力。',
  }),
  task('P1-KL-REPLACE-MODIFY-FACE', 'kernel-license', 'Replace Face / Modify Fillet 内核 ADR', {
    source: 'docs/architecture/AIRR-P1A-F7-DIRECT-EDIT-2026-12-08.md',
    phase: 'P1A', wave: 'W4', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel',
    notes: 'Replace/Modify 待内核/许可 ADR。',
  }),
  task('P1-KL-CURVE-PATTERN', 'kernel-license', 'Curve Pattern 内核 ADR', {
    source: 'docs/architecture/AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08.md',
    phase: 'P1A', wave: 'W4', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel',
    notes: '路径/方向/锁面/失败；FreeCAD 无等价。',
  }),
  task('P1-KL-SURFACES-CURVES', 'kernel-license', '曲面/曲线内核、连续性与偏差 ADR/spike', {
    source: 'docs/architecture/AIRR-P1B-F10-SURFACES-CURVES-2026-12-08.md; docs/architecture/AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08.md',
    phase: 'P1A/P1B', wave: 'W5', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel',
    notes: 'Surface 7/Curve 11/Helix/Wrap/Emboss；连续性/偏差/许可待 ADR。',
  }),
  task('P1-KL-SHEETMETAL-FRAMES', 'kernel-license', '钣金/框架/Flex PCB 内核、标准库与许可 ADR', {
    source: 'docs/architecture/AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08.md',
    phase: 'P1B', wave: 'W5', status: 'blocked-kernel',
    blockedBy: [], ownerType: 'kernel/legal',
    notes: '展开图/折弯/标准型材/许可待 ADR/spike。',
  }),
  task('P1-KL-MBD-STEP', 'kernel-license', 'STEP/IGES/healing blocked-license 与 MBD 导出 ADR', {
    source: 'docs/architecture/AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08.md; docs/architecture/EXCEPTIONS.md X-07',
    phase: 'P1B', wave: 'W5', status: 'blocked-license',
    blockedBy: [], ownerType: 'legal/kernel',
    notes: 'P0-09：3D InterOp/STEP/healing 未授权；入口必须 fail-closed。',
  }),
  task('P1-KL-FONT-GLYPH', 'kernel-license', 'Text glyph/font provider 资产与字体许可 ADR', {
    source: 'docs/architecture/ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md',
    phase: 'P1A', wave: 'W1', status: 'blocked-license',
    blockedBy: [], ownerType: 'legal/architecture',
    notes: '解析器/字体资产/用户导入/CJK/缓存/安全/许可待定；ADR 未批准不引入依赖。',
  }),
  task('P1-KL-HOLE-STANDARDS', 'kernel-license', 'Hole 钻表/标准孔径/螺纹数据版本与许可 ADR', {
    source: 'docs/architecture/AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08.md',
    phase: 'P1A', wave: 'W4', status: 'blocked-license',
    blockedBy: [], ownerType: 'legal/platform',
    notes: '标准表数据版本/许可/来源必须可审计；未批准前 Hole 标准孔径不得宣称。',
  }),
  task('P1-KL-SOLVER-LICENSE', 'kernel-license', 'libslvs GPL 纯 SaaS 边界/SBOM/绳墨替换 conformance', {
    source: 'docs/architecture/ADR-G2-06-native-constraint-solver.md; docs/architecture/EXCEPTIONS.md X-08',
    phase: 'P1A', wave: 'W1', status: 'blocked-license',
    blockedBy: [], ownerType: 'legal/solver',
    notes: '禁止进客户端/on-prem；SBOM/legal/provenance；绳墨替换需 conformance。',
  }),
  task('P1-KL-TRUEFORM-BACKEND', 'kernel-license', 'TrueForm 第二后端/几何持久化边界 ADR 与许可复核', {
    source: 'docs/architecture/ADR-G0-05-geometry-persistence-trueform.md; docs/architecture/EXCEPTIONS.md X-07',
    phase: 'P1A', wave: 'W5', status: 'pending-owner',
    blockedBy: [], ownerType: 'kernel/architecture',
    notes: '真形只经 SolidKernel.h；SAB 兼容/双后端一致性/迁移/回滚未完成。',
  }),
  task('P1-KL-DECAL-DISPLAY', 'kernel-license', 'Decal 非几何显示管线 ADR', {
    source: 'docs/architecture/AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08.md',
    phase: 'P1B', wave: 'W5', status: 'pending-owner',
    blockedBy: [], ownerType: 'rendering/architecture',
    notes: 'Decal 非几何；需独立显示管线 ADR，不得先做材质 UI 再定管线。',
  }),
]);

// ---------------------------------------------------------------------------
// Test / evidence tasks
// ---------------------------------------------------------------------------

export const TEST_TASKS = Object.freeze([
  task('P1-TEST-SHARED-CONTRACTS', 'test', 'shared 契约/单测/freeze/bundle 门', {
    source: 'docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md',
    phase: 'P1A', wave: 'W2', status: 'blocked',
    blockedBy: ['P1-AIRR-EVIDENCE-SCALE'],
    ownerType: 'qa/platform',
    notes: '每次 shared 导出/语义变更同 PR 更新 contract/modeling/rpc-validator freeze。',
  }),
  task('P1-TEST-STANDALONEDB', 'test', 'StandaloneDb/旧 fixture/迁移/回滚测试', {
    source: 'docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md',
    phase: 'P1A', wave: 'W3', status: 'blocked',
    blockedBy: ['P1-AIRR-S4-MIGRATION', 'P1-EN-S1-05', 'P1-CO-X30'],
    ownerType: 'qa/data',
    notes: '旧 fixture、unknown version 拒绝、recreate-only；不得只报 jsdom。',
  }),
  task('P1-TEST-REAL-STACK-SKETCH', 'test', '草图真栈 e2e（创建/编辑/约束/尺寸/诊断/冷开）', {
    source: 'docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md',
    phase: 'P1A', wave: 'W4', status: 'blocked-evidence',
    blockedBy: ['P1-AIRR-SKETCH-DOMAIN', 'P1-EN-S4-01', 'P1-EN-S4-05'],
    ownerType: 'qa/evidence',
    notes: '需 accepted Onshape 证据 + 真栈；jsdom-only 不构成完成。',
  }),
  task('P1-TEST-REAL-STACK-FEATURES', 'test', '特征真栈 e2e（F-2..F-9/F13-F15/F-16）', {
    source: 'docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md',
    phase: 'P1A', wave: 'W6', status: 'blocked-evidence',
    blockedBy: ['P1-AIRR-FEATURE-PLATFORM', 'P1-EN-F2', 'P1-EN-F3', 'P1-EN-F5'],
    ownerType: 'qa/evidence',
    notes: '每个特征主路径+失败/边界；W0-B accepted 为门。',
  }),
  task('P1-TEST-FAILURE-COLD-OPEN', 'test', '失败/undo/redo/冷开/持久化证据', {
    source: 'docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: ['P1-AIRR-EVIDENCE-SCALE', 'P1-EN-S8-02', 'P1-CO-X05'],
    ownerType: 'qa',
    notes: '失败零写、undo 一组、冷开可复现；X-05 非可逆 op 仍开放。',
  }),
  task('P1-TEST-GEOMETRY-ORACLE', 'test', '几何 oracle：体积/质心/bbox/实体数/面边数', {
    source: 'docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md',
    phase: 'P1A', wave: 'W6', status: 'blocked-evidence',
    blockedBy: ['P1-AIRR-EVIDENCE-SCALE', 'P1-EN-S8-02'],
    ownerType: 'qa',
    notes: 'OS-GEO + XJ-E4；不得用 FreeCAD 补 oracle。',
  }),
  task('P1-TEST-SOLVER-CONFORMANCE', 'test', 'Solver conformance/黄金向量/双跑/solvedHash', {
    source: 'docs/architecture/AIRR-P1A-SOLVER-WORKER-2026-12-08.md',
    phase: 'P1A', wave: 'W2', status: 'blocked',
    blockedBy: ['P1-EN-S3-02', 'P1-ADR-CONTINUITY-CAPABILITY-GATE'],
    ownerType: 'qa/solver',
    notes: '代表子集 solved+DOF0；failed/over 零写；under outputEligible=false。',
  }),
  task('P1-TEST-UI-VISUAL', 'test', 'Onshape 1:1 UI/视觉基线/回归', {
    source: 'docs/adr/0001-itwin-imodel-data-model.md; docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md#S7-09',
    phase: 'P1A', wave: 'W6', status: 'blocked-evidence',
    blockedBy: ['P1-AIRR-UI-FRAMEWORK', 'P1-EN-S7-05', 'P1-CO-VISUAL'],
    ownerType: 'qa/ui',
    notes: '旧视觉钉版存在但不等于 Phase 1；需按 Onshape live 重建。',
  }),
  task('P1-TEST-PERF-200-1000', 'test', '规模/性能：200/1000 特征、超大草图 p50/p95', {
    source: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S8',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: ['P1-EN-S8-03', 'P1-EN-S3-06'],
    ownerType: 'qa',
    notes: '无现成基线；不得编造数值；超限 fail-closed。',
  }),
  task('P1-TEST-EVIDENCE-CI', 'test', '证据 CI/托管 native CI/verify-stack 门', {
    source: 'docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md; docs/architecture/EXCEPTIONS.md X-09',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: ['P1-EN-S8-04', 'P1-CO-X09', 'P1-REL-VERIFY-STACK'],
    ownerType: 'platform/ci',
    notes: 'X-09：backend feature/native/editor 未进托管 CI；需 runner/ctest/feature jobs。',
  }),
]);

// ---------------------------------------------------------------------------
// Release tasks
// ---------------------------------------------------------------------------

export const RELEASE_TASKS = Object.freeze([
  task('P1-REL-FREEZE-BUNDLE', 'release', 'contract/modeling/rpc-validator freeze 与 bundle 同批更新', {
    source: 'docs/architecture/INTERFACE-FREEZE-MATRIX.md; docs/architecture/EXCEPTIONS.md X-31',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: ['P1-TEST-SHARED-CONTRACTS'],
    ownerType: 'release/platform',
    notes: 'X-31 已关闭但每次 validator 语义变更仍须同 PR 更新 manifest；不得绕过。',
  }),
  task('P1-REL-PAIRED-RELEASE', 'release', 'shared → backend → web 同批次发布与版本 bump', {
    source: 'docs/architecture/INTERFACE-FREEZE-MATRIX.md',
    phase: 'P1A', wave: 'W7', status: 'blocked',
    blockedBy: ['P1-REL-FREEZE-BUNDLE', 'P1-AIRR-IDENTITY-WIRING'],
    ownerType: 'release',
    notes: '双端同发布；workspace 产物顺序 shared→editor→viewer；不得只发一端。',
  }),
  task('P1-REL-VERIFY-STACK', 'release', 'verify-stack 全绿与真栈证据', {
    source: 'docs/DEVELOPMENT-RULES.md',
    phase: 'P1A', wave: 'W7', status: 'blocked',
    blockedBy: ['P1-REL-PAIRED-RELEASE', 'P1-TEST-REAL-STACK-SKETCH', 'P1-TEST-REAL-STACK-FEATURES'],
    ownerType: 'release/qa',
    notes: 'verify-stack 13/13 为既有基线；本轮改动必须重跑。',
  }),
  task('P1-REL-X30-NOTES', 'release', 'X-30 recreate-only 发布说明与旧 1.0.4 重建指引', {
    source: 'docs/architecture/EXCEPTIONS.md X-30',
    phase: 'P1A', wave: 'W7', status: 'not-started',
    blockedBy: [],
    ownerType: 'release/data',
    notes: 'X-30 已选 recreate-only；发布说明必须写明 pre-M3 1.0.4 文档需重建；不得宣称兼容已修复。',
  }),
  task('P1-REL-NATIVE-PROVENANCE', 'release', 'native addon 握手导出/版本/来源进入发布 manifest', {
    source: 'docs/architecture/EXCEPTIONS.md X-07',
    phase: 'P1A', wave: 'W7', status: 'blocked',
    blockedBy: ['P1-CO-X07'],
    ownerType: 'release/native',
    notes: '发布产物携带/记录新 addon；托管 native CI；X-07 未关闭前不得宣称运行时冻结。',
  }),
  task('P1-REL-PARITY-CLOSURE', 'release', '145 行 accepted 证据 + XJ E0–E5 的 Phase 1 结项审计', {
    source: 'docs/parity/phase1-parity-matrix.json; docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md',
    phase: 'P1A/P1B/P2', wave: 'W7', status: 'blocked',
    blockedBy: ['P1-AIRR-EVIDENCE-SCALE', 'P1-EN-S8-02'],
    ownerType: 'owner-arb/release',
    notes: 'accepted=0 当前；P2 两行 out-of-scope；不得以 Draft AIRR 覆盖当完成。',
  }),
  task('P1-REL-GATE-DECLARATION', 'release', 'Gate/Stage/release 状态声明与不宣称检查', {
    source: 'docs/DEVELOPMENT-RULES.md; docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md#S6',
    phase: 'P1A', wave: 'W7', status: 'blocked',
    blockedBy: ['P1-REL-PARITY-CLOSURE', 'P1-REL-VERIFY-STACK'],
    ownerType: 'owner-arb',
    notes: 'G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；任何变化需独立评审。',
  }),
]);

// ---------------------------------------------------------------------------
// Carry-over items (only where documented)
// ---------------------------------------------------------------------------

export const CARRY_OVER_TASKS = Object.freeze([
  task('P1-CO-X05', 'carry-over', 'X-05：草图 insertSketch/updateSketch 整体覆写 op 非 invertible', {
    source: 'docs/architecture/EXCEPTIONS.md#X-05',
    phase: 'P1A', wave: 'W2', status: 'blocked',
    blockedBy: [], ownerType: 'backend/sketch',
    notes: 'Undo 不完整；2026-12-31 到期。Phase 1 的 undo 组/编辑器必须先关闭或正式 HITL+审计；不得宣称可撤销完成。',
  }),
  task('P1-CO-X07', 'carry-over', 'X-07：Native PSBRep 运行时握手残余仍 open', {
    source: 'docs/architecture/EXCEPTIONS.md#X-07',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: [], ownerType: 'native/architecture',
    notes: '未做：N3C 未知数值 op、N3D 快照负例、三个非 op 入口真栈、发布产物记录、托管 native CI、进程内 _nativeDb 旁路。',
  }),
  task('P1-CO-X09', 'carry-over', 'X-09：backend feature/native/editor 未进托管 CI', {
    source: 'docs/architecture/EXCEPTIONS.md#X-09',
    phase: 'P1A', wave: 'W6', status: 'blocked',
    blockedBy: [], ownerType: 'platform/ci',
    notes: '发布门依赖本地人工；需 Windows runner/native ctest/feature 测试 job；X-29 残余跟踪于此。',
  }),
  task('P1-CO-X11', 'carry-over', 'X-11：shared strict:false / interfaceVersion 无运行时协商', {
    source: 'docs/architecture/EXCEPTIONS.md#X-11',
    phase: 'P1A', wave: 'W2', status: 'blocked',
    blockedBy: [], ownerType: 'platform/shared',
    notes: '契约漂移无法在运行时发现；Phase 1 跨版本发布前需 strict/handshake/生成类型白名单或登记例外。',
  }),
  task('P1-CO-X30', 'carry-over', 'X-30：pre-M3 1.0.4 recreate-only 决策', {
    source: 'docs/architecture/EXCEPTIONS.md#X-30',
    phase: 'P1A', wave: 'W1', status: 'decided',
    blockedBy: [], ownerType: 'owner',
    notes: '2026-12-07 Owner 决定 recreate-only；不构建 in-place repair；不是“兼容已修复”；发布说明需写明。',
  }),
  task('P1-CO-X31', 'carry-over', 'X-31：rpc-validator freeze gate（已关闭，保持）', {
    source: 'docs/architecture/EXCEPTIONS.md#X-31',
    phase: 'P1A', wave: 'W2', status: 'closed',
    blockedBy: [], ownerType: 'platform/shared',
    notes: '2026-12-07 已关闭：check-rpc-validator-freeze 冻结 v2-fields.ts token 流；后续语义变更须同 PR 更新 manifest，不得绕过。',
  }),
  task('P1-CO-X32', 'carry-over', 'X-32：applyLubanCad104Migration 非跨阶段 all-or-nothing', {
    source: 'docs/architecture/EXCEPTIONS.md#X-32',
    phase: 'P1A', wave: 'W2', status: 'accepted-residual',
    blockedBy: [], ownerType: 'backend/data',
    notes: '2026-12-07 接受残余；仅支持 CLI/staged 路径；直接服务调用不在支持范围；不得宣称跨阶段全有或全无。',
  }),
  task('P1-CO-X33', 'carry-over', 'X-33：TopologyBinding outputRevision 暂存 DocumentIdentity（interim）', {
    source: 'docs/architecture/EXCEPTIONS.md#X-33',
    phase: 'P1A', wave: 'W2', status: 'pending-owner',
    blockedBy: [], ownerType: 'backend/architecture',
    notes: 'FeaturePort schema ADR 未批；迁移前不得宣称 FeaturePort 完成或多 output port。',
  }),
  task('P1-CO-VISUAL', 'carry-over', 'visual e2e / 视觉钉版：旧基线不等于 Phase 1 Onshape 1:1', {
    source: 'docs/adr/0001-itwin-imodel-data-model.md; docs/architecture/AIRR-P1A-UI-FRAMEWORK-2026-12-08.md#S7-09',
    phase: 'P1A', wave: 'W5', status: 'not-started',
    blockedBy: ['P1-AIRR-UI-FRAMEWORK'], ownerType: 'qa/ui',
    notes: '旧 visual.spec 钉版为 :5300/:5301 时代；Phase 1 需按 Onshape live 重建 UI/视觉基线并纳入 CI。',
  }),
  task('P1-CO-DEMO', 'carry-over', 'demo 数据/展示素材清理（2026-12-07 已执行）', {
    source: 'docs/UI-ONSHAPE-PARITY-2026-11-02.md#2026-12-07-清理; docs/architecture/EXCEPTIONS.md#X-30',
    phase: 'P1A', wave: 'W0', status: 'closed',
    blockedBy: [], ownerType: 'owner',
    notes: '按 owner「架构/技术路线定型前不保留 demo 数据」删除未引用截图/视频；X-30 recreate-only 与此一致。',
  }),
  task('P1-CO-QUADRANT-EVIDENCE', 'carry-over', 'Quadrant 约束：SK-K18 已按 Owner 2026-12-08 决定新增（证据待采）', {
    source: 'docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md; docs/architecture/ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md',
    phase: 'P1A', wave: 'W0', status: 'decided',
    blockedBy: [], ownerType: 'owner-arb/evidence',
    notes: '2026-12-08 Owner 决定新增 SK-K18（not-collected）并重算计数；证据采集/第二人复核/实现仍待后续。未 accepted 前 Quadrant 不得标 F/不得以 K16/K17 代替。',
  }),
  task('P1-CO-SLOT-LEGACY', 'carry-over', 'Slot 能力口径：capability 显示 full，但实现仍走 legacy v1 slotWidth 独立副本', {
    source: 'docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md; luban-cad/apps/web capabilities/SketchSlotTool（只读审计）',
    phase: 'P1A', wave: 'W2', status: 'pending-owner',
    blockedBy: ['P1-AIRR-S4-ENTITIES', 'P1-ADR-CONIC-SLOT-SCHEMA'], ownerType: 'sketch/ui',
    notes: 'ADR/决策要求 Slot relation-owned + 稳定实例 ID；现状为 legacy updateSketch + v1 slotWidth 独立几何。需校正能力账本/注释或实现 v2 relation；未校正前不得宣称 Slot full。',
  }),
  task('P1-CO-FREEZE-MATRIX-189', 'carry-over', 'INTERFACE-FREEZE-MATRIX 1.89 sketch v2 状态落后于代码/证据', {
    source: 'docs/architecture/INTERFACE-FREEZE-MATRIX.md:29; docs/architecture/PHASE-1A-REUSE-AND-IMPACT-MAP-2026-12-08.md §9.5',
    phase: 'P1A', wave: 'W2', status: 'pending-owner',
    blockedBy: [], ownerType: 'owner-arb/platform',
    notes: '矩阵仍写“shared-only/default-off/未接 backend/web/真栈”，但公开工作树已有 web v2 路径与 checked-in 隔离真栈 e2e；需 owner/CCB 校正，不得用旧状态否定已有切片，也不得据此宣称 full。',
  }),
  task('P1-CO-RPC-STATUS-OPGROUP', 'carry-over', 'AG1-RPC-V2-WRITE-STATUS 的 “operation groups 未做” 表述需区分成员组未接 vs 组不存在', {
    source: 'docs/architecture/AG1-RPC-V2-WRITE-STATUS-2026-12-07.md:39; docs/architecture/PHASE-1A-REUSE-AND-IMPACT-MAP-2026-12-08.md §9.5',
    phase: 'P1A', wave: 'W2', status: 'pending-owner',
    blockedBy: [], ownerType: 'platform/shared',
    notes: 'C7/applyFeatureOps/组 RPC 已落地，但 v2 成员组（memory-model refs）未接；状态文档应写“v2 成员组未接”，避免 S2-06 复用判断误判为“组不存在”。',
  }),
]);

export const STATIC_TASKS = Object.freeze([
  ...AIRR_TASKS,
  ...ADR_TASKS,
  ...ENABLER_TASKS,
  ...FEATURE_FAMILY_TASKS,
  ...KERNEL_LICENSE_TASKS,
  ...TEST_TASKS,
  ...RELEASE_TASKS,
  ...CARRY_OVER_TASKS,
]);

/** Expected counts used by the generator/verifier. */
export const EXPECTED_COUNTS = Object.freeze({
  airr: 35,
  adr: 5,
  enabler: 59,
  matrixRow: 145,
  evidenceRow: 145,
});

/**
 * Build the matrix-row task for one matrix row.
 *
 * @param {object} row matrix row
 * @param {object} context {airrTaskIds, evidenceTaskId, extraBlockers, status, wave}
 */
export function matrixRowTask(row, context) {
  const blockedBy = [
    context.evidenceTaskId,
    ...context.airrTaskIds,
    ...(context.extraBlockers ?? []),
  ];
  return {
    id: `P1-MX-${row.id}`,
    kind: 'matrix-row',
    title: `${row.id} ${row.onshapeBenchmark}`,
    source: `docs/parity/phase1-parity-matrix.json#${row.id}`,
    phase: row.phase,
    wave: context.wave,
    status: context.status,
    blockedBy: [...new Set(blockedBy)],
    gate: GATE,
    ownerType: context.ownerType ?? 'feature/sketch',
    notes: context.notes ?? '矩阵行实现/验收；AIRR 未批准、证据未 accepted 前不得开工或宣称完成。',
    matrixRowId: row.id,
    benchmark: row.onshapeBenchmark,
    xjStatus: row.xjStatus,
    acceptanceStatus: row.acceptanceStatus,
    airrCoverage: context.airrTaskIds,
  };
}

/** Build the per-row evidence task for one matrix row. */
export function evidenceRowTask(row) {
  const status =
    row.phase === 'P2'
      ? 'out-of-scope'
      : row.onshapeEvidence.status === 'reviewed'
        ? 'in-progress'
        : 'not-started';
  const wave = row.phase === 'P1B' || row.phase === 'P2' ? 'W7' : 'W0';
  const notes =
    row.phase === 'P2'
      ? 'P2/out-of-scope（Batch 0 D-R9）；不作为 W0 采集任务；不得实现或占位。'
      : row.onshapeEvidence.status === 'reviewed'
        ? 'reviewed only（Owner 确认，无第二人复核）；accepted=0；已知缺口未闭，未 accepted 不得标 F。'
        : 'not-collected；按 W0 队列采集；原始 DOM/截图/trace 留私有通道，公共仓只放脱敏指针。';
  return {
    id: `P1-EV-${row.id}`,
    kind: 'evidence-row',
    title: `证据 ${row.id} ${row.onshapeBenchmark}`,
    source: `docs/parity/phase1-parity-matrix.json#${row.id}; docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`,
    phase: row.phase,
    wave,
    status,
    blockedBy: [],
    gate: GATE,
    ownerType: 'evidence',
    notes,
    matrixRowId: row.id,
    benchmark: row.onshapeBenchmark,
    evidenceStatus: row.onshapeEvidence.status,
    evidencePointer: row.onshapeEvidence.pointer,
    evidenceTypes: row.onshapeEvidence.types,
    acceptanceStatus: row.acceptanceStatus,
  };
}
