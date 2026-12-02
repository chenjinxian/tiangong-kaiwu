/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Pinning test for repo-root scripts/generate-env.ps1 (RW2-T1): the $envMap
 * template must own BFF_UPSTREAM with the same default as the nginx service in
 * root docker-compose.yml (BFF v1 缺省直达宿主 MS), and must select the
 * N10/D27 local/LAN solver profile explicitly (local-lan default; an operator's
 * single-user choice is preserved). Text-level assertions — this repo has no
 * PowerShell test infrastructure.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const envScript = readFileSync(join(repoRoot, 'scripts', 'generate-env.ps1'), 'utf8');
const compose = readFileSync(join(repoRoot, 'docker-compose.yml'), 'utf8');
const envExample = readFileSync(join(repoRoot, '.env.example'), 'utf8');

describe('generate-env.ps1 $envMap', () => {
  it('owns BFF_UPSTREAM defaulting to the host MS (compose parity)', () => {
    expect(envScript).toMatch(/'BFF_UPSTREAM'\s*=\s*'host\.docker\.internal:5401'/);
    expect(compose).toContain('BFF_UPSTREAM:-host.docker.internal:5401');
  });

  it('documents BFF_UPSTREAM in .env.example next to MS_UPSTREAM', () => {
    expect(envExample).toMatch(/^# BFF_UPSTREAM=/m);
    // 注释须与 MS_UPSTREAM 注释相邻（同一「根 docker-compose.yml 专属」段）。
    // 前面的容器 MS 段也有 `# MS_UPSTREAM=`，因此从该段标题之后再定位。
    const composeSection = envExample.indexOf('# ---------- 根 docker-compose.yml 专属 ----------');
    expect(composeSection).toBeGreaterThan(-1);
    const msLine = envExample.indexOf('# MS_UPSTREAM=', composeSection);
    const bffLine = envExample.indexOf('# BFF_UPSTREAM=', composeSection);
    expect(msLine).toBeGreaterThan(-1);
    expect(bffLine).toBeGreaterThan(msLine);
    expect(bffLine - msLine).toBeLessThan(300);
  });

  it('selects the N10/D27 local-lan solver profile by default', () => {
    expect(envScript).toMatch(/'LUBAN_SOLVER_PROFILE'\s*=\s*'local-lan'/);
    // Compose selects local-lan when unset, without masking an explicit
    // empty/unknown value (single-dash default, not `:-`).
    expect(compose).toMatch(/\$[{]LUBAN_SOLVER_PROFILE-local-lan[}]/u);
    // Merge path preserves an explicit operator value (e.g. single-user).
    expect(envScript).toMatch(/-cnotcontains \$solverProfile/);
    expect(envScript).not.toMatch(/LUBAN_SOLVER_PROFILE.*\b(prod|production|cloud)\b/i);
  });
});
