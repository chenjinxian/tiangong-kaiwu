# ============================================================
# e2e-s5-seed-pilot.ps1 — checked-in runner for the S5 V1→v2 seed
# migration pilot (test-only, 2026-12-13).
#
# It starts ITS OWN Vite server on E2E_S5_SEED_WEB_PORT (default 15317)
# through luban-cad/apps/web/playwright.s5-seed-pilot.config.ts. It never
# reuses the live :5300 dev server or another spec's server, and it never
# starts/stops Docker, the modeling-server or the TCP proxy.
#
# The pilot migrates ONE spec (e2e/sketch-face-plane.spec.ts) to the public
# v2 sketch RPCs: createSketchV2 + applySketchEdit + getSketchDesign +
# getSketchV2Output, with the product UI face pick / SketchDialog / FeatureDialog
# paths kept. The V1 wire stays in place for the other specs; the pilot
# asserts ZERO insertSketch/updateSketch/updateSketchConstraint frames.
#
# PREREQUISITES
#   1. Hub/WA/Azurite are the ALREADY-RUNNING RELEASE stack, reached through
#      the checked-in TCP proxy (29100 Hub / 29101 MS / 29102 WA / 29105
#      Azurite). modeling-server is the CANDIDATE host process behind that
#      proxy. Only the Playwright Vite web server (:15317) is isolated; this
#      runner does NOT provide an isolated stack or a fresh database. Point the
#      E2E_* variables at the proxy and the script refuses the live direct
#      defaults (Hub :5400, MS :5401, WA :5402, Azurite :10500/10501/10502).
#   2. The candidate modeling-server host process must already be running on
#      E2E_MS_URL (candidate artifact tree) with this exact gate profile:
#        NODE_ENV=production
#        RPC_SKETCH_V2_MODE=enforce
#        RPC_V2_FIELDS_MODE=enforce
#        SKETCH_V2_CREATE=on
#        SKETCH_V2_DELETE=on
#        SKETCH_V2_OUTPUT_RPC=on
#        SKETCH_V2_OUTPUT_MODE=enforce
#        SKETCH_V2_FEATURE_CONSUME=on
#        SKETCH_V2_DIMENSION_EXPRESSION=enforce
#        SKETCH_V2_SOLVER_MODE=worker
#        SKETCH_V2_SHARED_VERTEX_REGIONS=enforce
#        SKETCH_OUTPUT_RECORD_V105_ENABLED=true
#        SKETCH_V2_OUTPUT_UNDO_GROUP=on
#        SKETCH_V2_RELATIONS=on
#        NAMING_V2_ENABLED=true
#        LUBAN_SOLVER_PROFILE=local-lan
#        LUBAN_SOLVER_MODE=worker
#        LUBAN_SLVS_NODE=<candidate>\native\slvs\build\Release\slvs.node
#        LUBAN_COMMAND_JOURNAL_HIGH_WATER_DIR=<fresh empty dir>
#      Default candidate artifact tree (repo-relative, never started here):
#        <repo>\dist-backend\modeling-server-s4f-candidate
#      Start it manually with: node dist/main.js (host :5401 / proxy upstream).
#      The runner cannot introspect another process's environment; the gate
#      profile above is the operator-declared launch contract, recorded in the
#      evidence but not machine-verified by this script.
#   3. E2E_TEST_USER_EMAIL/PASSWORD for the Hub admin (or IMODELHUB_ADMIN_* in
#      the root .env). auth.setup only refreshes/logs in (E2E_SKIP_SEED_RESET=1);
#      the spec creates its own fresh B-model document with unique names.
#   4. Run serial only: no concurrent Playwright/runner may share this stack.
#      If the Hub returns 429 or the auth session rotates, stop and report.
#      Do not run auth before the operator's cooldown window.
#
# Example (S5 proxy ports; upstream live stack + candidate MS must be running):
#   $env:E2E_HUB_URL          = 'http://127.0.0.1:29100'
#   $env:E2E_MS_URL           = 'http://127.0.0.1:29101'
#   $env:E2E_WA_URL           = 'http://127.0.0.1:29102'
#   $env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:29105'
#   $env:SKETCH_V2_E2E_MODE   = 'enforce'
#   powershell -NoProfile -File scripts/e2e-s5-seed-pilot.ps1
#
# Evidence: JSON + sanitized log under -OutDir
# (default %TEMP%\s5-seed-pilot-e2e-<timestamp>). Tokens and absolute paths are
# redacted. auth.setup's session file is restored to its pre-run bytes in a
# finally block around the Playwright/evidence pipeline.
#
# This runner does not commit, publish, change product code, enable tools or
# claim S5 unblocked/release/QA status.
# ============================================================
[CmdletBinding()]
param(
    [string]$OutDir = '',
    [int]$WebPort = 15317,
    [string]$CandidateDir = '',
    [switch]$SkipCandidateCheck
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
if ([string]::IsNullOrWhiteSpace($CandidateDir)) {
    $CandidateDir = Join-Path $RepoRoot 'dist-backend\modeling-server-s4f-candidate'
}
$CandidateDir = [System.IO.Path]::GetFullPath($CandidateDir)
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "s5-seed-pilot-e2e-$Stamp"
}
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# --- 0. evidence identity: commit + shared RPC contract version -------------
$CommitSha = 'unavailable'
try {
    $CommitSha = ((& git -C $RepoRoot rev-parse HEAD 2>$null) | Select-Object -First 1).Trim()
} catch {
    $CommitSha = 'unavailable'
}
$SharedInterfaceVersion = 'unavailable'
$SharedIfaceFile = Join-Path $RepoRoot 'luban-cad\packages\shared\src\rpc\LubanFeatureRpcInterface.ts'
if (Test-Path -LiteralPath $SharedIfaceFile) {
    $ifaceMatch = Select-String -LiteralPath $SharedIfaceFile -Pattern 'interfaceVersion\s*=\s*"([^"]+)"' |
        Select-Object -First 1
    if ($null -ne $ifaceMatch) {
        $SharedInterfaceVersion = $ifaceMatch.Matches[0].Groups[1].Value
    }
}
if ($SharedInterfaceVersion -ne '1.92.0') {
    Write-Host "WARNING: shared LubanFeatureRpcInterface.interfaceVersion=$SharedInterfaceVersion (pilot was validated against 1.92.0)." -ForegroundColor Yellow
}

function Fail([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

# --- 0a. web port must not be live / a known e2e port ----------------------
if ($WebPort -le 0) { Fail "WebPort must be a positive integer (got $WebPort)." }
$reservedWebPorts = @(5300, 5301, 5400, 5401, 5402, 5403, 10500, 10501, 10502,
    15300, 15310, 15312, 15313, 15314, 15315, 15316, 15320, 15321)
$reservedWebPorts += 15325..15334
if ($reservedWebPorts -contains $WebPort) {
    Fail "WebPort $WebPort is a live/known e2e port; choose an unused port (default 15317)."
}

function Test-IsLocalOrWildcardHost([string]$HostName) {
    $normalized = $HostName.Trim().TrimStart('[').TrimEnd(']').TrimEnd('.').ToLowerInvariant()
    return @('127.0.0.1', 'localhost', '::1', '0.0.0.0', '::') -contains $normalized
}

# --- 0b. fail closed on missing/live endpoints ------------------------------
foreach ($name in @('E2E_HUB_URL', 'E2E_MS_URL', 'E2E_AZURITE_ENDPOINT', 'E2E_WA_URL')) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        Fail "$name is required; point it at the running stack (never live defaults). See the header of this script."
    }
}
$liveChecks = @(
    @{ Name = 'E2E_HUB_URL'; Ports = @(5400) },
    @{ Name = 'E2E_MS_URL'; Ports = @(5401) },
    @{ Name = 'E2E_WA_URL'; Ports = @(5402) },
    @{ Name = 'E2E_AZURITE_ENDPOINT'; Ports = @(10500, 10501, 10502) }
)
foreach ($check in $liveChecks) {
    $raw = [Environment]::GetEnvironmentVariable($check.Name)
    if ([string]::IsNullOrWhiteSpace($raw)) { continue }
    try { $uri = [Uri]$raw } catch { Fail "$($check.Name) is not a valid URL" }
    if ((Test-IsLocalOrWildcardHost $uri.Host) -and ($check.Ports -contains $uri.Port)) {
        Fail "$($check.Name) points at a live stack direct port ($($check.Ports -join '/')) on $($uri.Host); refusing to run. Use the proxy ports (29100/29101/29102/29105)."
    }
}
if (([string]::IsNullOrWhiteSpace($env:SKETCH_V2_E2E_MODE)) -or ($env:SKETCH_V2_E2E_MODE -ne 'enforce')) {
    Fail 'SKETCH_V2_E2E_MODE must be enforce (candidate MS v2 enforce profile).'
}

# --- 0c. candidate artifact tree (never started by this runner) -------------
$candidateMain = Join-Path $CandidateDir 'dist\main.js'
$candidateSlvs = Join-Path $CandidateDir 'native\slvs\build\Release\slvs.node'
if (-not $SkipCandidateCheck) {
    if (-not (Test-Path -LiteralPath $candidateMain)) {
        Fail "candidate modeling-server dist\main.js not found at $candidateMain (pass -CandidateDir or -SkipCandidateCheck)."
    }
    if (-not (Test-Path -LiteralPath $candidateSlvs)) {
        Fail "candidate solver addon not found at $candidateSlvs (pass -CandidateDir or -SkipCandidateCheck)."
    }
}

function Read-DotEnvValue([string]$Key) {
    $envPath = Join-Path $RepoRoot '.env'
    if (-not (Test-Path -LiteralPath $envPath)) { return $null }
    $line = Get-Content -LiteralPath $envPath |
        Where-Object { $_ -match "^$([regex]::Escape($Key))=" } |
        Select-Object -First 1
    if ($null -eq $line) { return $null }
    $value = $line.Substring($Key.Length + 1).Trim()
    if ($value.Length -ge 2) {
        $first = $value.Substring(0, 1)
        $last = $value.Substring($value.Length - 1, 1)
        if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
            $value = $value.Substring(1, $value.Length - 2)
        }
    }
    return $value
}

# Default seed user for the target Hub if the caller did not override it.
if ([string]::IsNullOrWhiteSpace($env:E2E_TEST_USER_EMAIL)) {
    $env:E2E_TEST_USER_EMAIL = if (-not [string]::IsNullOrWhiteSpace($env:IMODELHUB_ADMIN_EMAIL)) {
        $env:IMODELHUB_ADMIN_EMAIL
    } else { Read-DotEnvValue 'IMODELHUB_ADMIN_EMAIL' }
}
if ([string]::IsNullOrWhiteSpace($env:E2E_TEST_USER_PASSWORD)) {
    $env:E2E_TEST_USER_PASSWORD = if (-not [string]::IsNullOrWhiteSpace($env:IMODELHUB_ADMIN_PASSWORD)) {
        $env:IMODELHUB_ADMIN_PASSWORD
    } else { Read-DotEnvValue 'IMODELHUB_ADMIN_PASSWORD' }
}
if ([string]::IsNullOrWhiteSpace($env:E2E_TEST_USER_EMAIL) -or
    [string]::IsNullOrWhiteSpace($env:E2E_TEST_USER_PASSWORD)) {
    Fail 'E2E_TEST_USER_EMAIL/PASSWORD unresolved; set them or provide IMODELHUB_ADMIN_* in the root .env.'
}

# auth.setup only refreshes/logs in; the spec resets its own fresh B document.
$env:E2E_SKIP_SEED_RESET = '1'
$env:SKETCH_V2_E2E_MODE = 'enforce'
# Unique project/iModel names per invocation (never reuse a prior run's rows).
if ([string]::IsNullOrWhiteSpace($env:E2E_S5_SEED_PROJECT_NAME)) {
    $env:E2E_S5_SEED_PROJECT_NAME = "E2E S5 Seed Pilot $Stamp"
}
if ([string]::IsNullOrWhiteSpace($env:E2E_S5_SEED_IMODEL_NAME)) {
    $env:E2E_S5_SEED_IMODEL_NAME = "E2E S5 Seed Pilot Seed $Stamp"
}
$env:E2E_S5_SEED_WEB_PORT = [string]$WebPort
$env:E2E_S5_SEED_JSON_OUTPUT = Join-Path $OutDir 's5-seed-pilot-enforce.json'
$env:E2E_S5_SEED_OUTPUT_DIR = Join-Path $OutDir 'artifacts-s5-seed'

# The pilot must not overlap another Playwright/runner on the same stack.
if ([string]::IsNullOrWhiteSpace($env:PLAYWRIGHT_WORKERS)) {
    $env:PLAYWRIGHT_WORKERS = '1'
}

# --- 0d. MS preflight (the spec needs the candidate host process) -----------
$msHealthBefore = 'unavailable'
try {
    $msHealthBefore = (Invoke-RestMethod -Uri "$($env:E2E_MS_URL)/health" -TimeoutSec 10 -ErrorAction Stop) |
        ConvertTo-Json -Compress -Depth 8
} catch {
    Fail "candidate modeling-server is not reachable at E2E_MS_URL=$($env:E2E_MS_URL)/health: $($_.Exception.Message)"
}

function Wait-PortFree([int]$Port, [int]$TimeoutSeconds = 30) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        $client = New-Object System.Net.Sockets.TcpClient
        try {
            $client.Connect('127.0.0.1', $Port)
            $client.Close()
            Start-Sleep -Milliseconds 500
        } catch {
            try { $client.Close() } catch { }
            return $true
        }
    }
    return $false
}

# --- 1. sanitizer -----------------------------------------------------------
function Protect-Evidence([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $text = [System.IO.File]::ReadAllText($Path, $utf8)
    if ($null -eq $text) { return }

    $text = [regex]::Replace($text, 'eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}', '<redacted-jwt>')
    $text = [regex]::Replace($text, '(?i)(authorization\s*[:=]\s*bearer\s+)[^\s"''\\]+', '$1<redacted>')
    $text = [regex]::Replace($text, '(?i)((?:access[_-]?token|refresh[_-]?token|token|api[_-]?key|password)\s*[=:]\s*["'']?)[A-Za-z0-9._~+/=-]{8,}', '$1<redacted>')

    # Briefcase session directories carry a per-session UUID; redact the segment
    # (JSON-escaped double slashes included) before/after path replacement.
    $sessionPattern = '(?i)briefcase-cache[\\/]+sessions[\\/]+[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
    $text = [regex]::Replace($text, $sessionPattern, 'briefcase-cache/<redacted-session>')
    $text = [regex]::Replace($text, '(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b', '<redacted-uuid>')

    $replacements = [ordered]@{
        ($CandidateDir) = '<candidate>'
        ($CandidateDir.Replace('\', '/')) = '<candidate>'
        ($CandidateDir.Replace('\', '\\')) = '<candidate>'
        ($RepoRoot) = '<repo>'
        ($RepoRoot.Replace('\', '/')) = '<repo>'
        ($RepoRoot.Replace('\', '\\')) = '<repo>'
        ($env:TEMP) = '<temp>'
        ($env:TEMP.Replace('\', '/')) = '<temp>'
        ($env:TEMP.Replace('\', '\\')) = '<temp>'
        ($env:USERPROFILE) = '<user>'
        ($env:USERPROFILE.Replace('\', '/')) = '<user>'
        ($env:USERPROFILE.Replace('\', '\\')) = '<user>'
    }
    foreach ($pair in $replacements.GetEnumerator()) {
        if (-not [string]::IsNullOrWhiteSpace($pair.Key)) {
            $text = $text.Replace($pair.Key, $pair.Value)
        }
    }
    $text = [regex]::Replace($text, $sessionPattern, 'briefcase-cache/<redacted-session>')
    $text = [regex]::Replace($text, '(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b', '<redacted-uuid>')
    $text = [regex]::Replace($text, '(?i)D:[\\/]+Github[\\/]+[^\\/\s"'']+', '<workspace>')
    $text = [regex]::Replace($text, '(?i)C:\\Users\\[^\\\s"'']+', '<user>')
    [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

# --- 2. session preservation + run (restore in finally) ---------------------
$sessionBackup = $null
if (Test-Path -LiteralPath $SessionFile) {
    $sessionBackup = [System.IO.File]::ReadAllBytes($SessionFile)
}

$runExit = 1
$runError = $null
$webPortReleased = $false
$exit = 1
$rawLog = Join-Path $OutDir 's5-seed-pilot-enforce.raw.log'
$log = Join-Path $OutDir 's5-seed-pilot-enforce.log'
$envPath = Join-Path $OutDir 'runner-environment.txt'
$teardownPath = Join-Path $OutDir 'teardown.txt'
$gatesPath = Join-Path $OutDir 'candidate-gate-profile.txt'
$testSummaryPath = Join-Path $OutDir 'test-summary.json'
$dockerBefore = @()
$dockerAfter = @()
$dockerUnchanged = $false

try {
    if (-not (Wait-PortFree -Port $WebPort -TimeoutSeconds 30)) {
        throw "port $WebPort is still occupied; refusing to start the S5 seed pilot server"
    }

    function Get-DockerSnapshot {
        $docker = Get-Command docker -ErrorAction SilentlyContinue
        if ($null -eq $docker) { return @() }
        try {
            return @(& docker ps --format '{{.Names}}|{{.Image}}' 2>$null | Sort-Object)
        } catch {
            return @()
        }
    }
    # Non-interference proof: this runner only starts/stops its own Vite server.
    $dockerBefore = @(Get-DockerSnapshot)

    Write-Host "=== S5 v2 seed pilot e2e (web :$WebPort) ===" -ForegroundColor Cyan

    Push-Location $WebDir
    try {
        $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.s5-seed-pilot.config.ts > "' +
            $rawLog + '" 2>&1'
        & cmd.exe /d /s /c $cmdLine
        $exit = $LASTEXITCODE
    } finally {
        Pop-Location
    }
    $runExit = $exit

    Protect-Evidence -Path $rawLog
    Move-Item -LiteralPath $rawLog -Destination $log -Force

    # Test titles/IDs + stats, extracted before sanitizing the raw JSON.
    $nodeSummaryCode = @'
const fs = require('node:fs');
const report = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
const specs = [];
function walk(suite, inheritedFile) {
  const file = suite.file || inheritedFile;
  for (const spec of suite.specs || []) {
    specs.push({ file, title: spec.title, id: spec.id, line: spec.line, ok: spec.ok });
  }
  for (const child of suite.suites || []) walk(child, file);
}
for (const suite of report.suites || []) walk(suite, suite.file || '');
process.stdout.write(JSON.stringify({ stats: report.stats, specs }, null, 2));
'@
    try {
        & node -e $nodeSummaryCode $env:E2E_S5_SEED_JSON_OUTPUT |
            Set-Content -LiteralPath $testSummaryPath -Encoding utf8
    } catch {
        Set-Content -LiteralPath $testSummaryPath -Encoding utf8 -Value (
            "test-summary unavailable: $($_.Exception.Message)")
    }
    Protect-Evidence -Path $testSummaryPath
    Protect-Evidence -Path $env:E2E_S5_SEED_JSON_OUTPUT

    $webPortReleased = Wait-PortFree -Port $WebPort -TimeoutSeconds 30
    if (-not $webPortReleased) {
        Write-Host "port $WebPort is still occupied after the Playwright run" -ForegroundColor Red
        $runExit = 1
    }

    # --- 3. cleanup / evidence ------------------------------------------------
    $artifactDir = $env:E2E_S5_SEED_OUTPUT_DIR
    if (Test-Path -LiteralPath $artifactDir) {
        if ($runExit -eq 0) {
            Remove-Item -LiteralPath $artifactDir -Recurse -Force
        } else {
            # Keep Playwright error-context for diagnosis on failure; sanitize text evidence.
            Get-ChildItem -LiteralPath $artifactDir -Recurse -File |
                Where-Object { $_.Extension -in @('.md', '.txt', '.log', '.json') } |
                ForEach-Object { Protect-Evidence -Path $_.FullName }
        }
    }

    $dockerAfter = @(Get-DockerSnapshot)
    $dockerUnchanged = (($dockerBefore -join "`n") -eq ($dockerAfter -join "`n"))
    $msHealthAfter = 'unavailable'
    try {
        $msHealthAfter = (Invoke-RestMethod -Uri "$($env:E2E_MS_URL)/health" -TimeoutSec 10 -ErrorAction Stop) |
            ConvertTo-Json -Compress -Depth 8
    } catch {
        $msHealthAfter = "unavailable: $($_.Exception.Message)"
    }

    Set-Content -LiteralPath $envPath -Encoding utf8 -Value @(
        "S5 v2 seed pilot e2e runner evidence ($Stamp)",
        "commit-sha=$CommitSha",
        "shared-LubanFeatureRpcInterface-interfaceVersion=$SharedInterfaceVersion",
        "environment=web isolated Vite :$WebPort; Hub/WA/Azurite release stack via proxies 29100/29102/29105; modeling-server candidate host :5401 via proxy 29101",
        "isolation-claim=none (no isolated stack, no fresh database; unique self-created Hub document only)",
        "candidate-gate-profile-source=operator-declared launch contract (not introspected from the host process)",
        "seed-project-retention=unique Hub project/iModel retained for evidence/debugging (see teardown)",
        "test-summary=$testSummaryPath",
        "SKETCH_V2_E2E_MODE=enforce",
        "E2E_S5_SEED_PROJECT_NAME=$($env:E2E_S5_SEED_PROJECT_NAME)",
        "E2E_S5_SEED_IMODEL_NAME=$($env:E2E_S5_SEED_IMODEL_NAME)",
        "E2E_S5_SEED_WEB_PORT=$WebPort",
        "web-port-released-after-run=$webPortReleased",
        "E2E_HUB_URL=$($env:E2E_HUB_URL)",
        "E2E_MS_URL=$($env:E2E_MS_URL)",
        "E2E_WA_URL=$($env:E2E_WA_URL)",
        "E2E_AZURITE_ENDPOINT=$($env:E2E_AZURITE_ENDPOINT)",
        "candidate-dir=$CandidateDir",
        "candidate-main-present=$(Test-Path -LiteralPath $candidateMain)",
        "candidate-slvs-present=$(Test-Path -LiteralPath $candidateSlvs)",
        "ms-health-before=$msHealthBefore",
        "ms-health-after=$msHealthAfter",
        "docker-containers-unchanged=$dockerUnchanged",
        "docker-containers-before=$($dockerBefore.Count)",
        "docker-containers-after=$($dockerAfter.Count)",
        "docker-containers=$($dockerAfter -join ';')"
    )
    Set-Content -LiteralPath $teardownPath -Encoding utf8 -Value @(
        "Runner cleanup (automated):",
        "  - Playwright webServer Vite process stopped (no reuseExistingServer)",
        "  - Playwright auth session file restored to its pre-run bytes (finally)",
        "  - run-local Playwright artifacts directory removed on success (kept on failure)",
        "  - web port $WebPort released: $webPortReleased",
        "  - Docker container names/images unchanged: $dockerUnchanged",
        "",
        "Environment limitation:",
        "  - ONLY the web Vite server is isolated. Hub/WA/Azurite are the already-running",
        "    release stack via the TCP proxies; modeling-server is the candidate host.",
        "    This run does not claim an isolated stack or a fresh database.",
        "",
        "Seed retention:",
        "  - unique project retained: $($env:E2E_S5_SEED_PROJECT_NAME)",
        "  - unique iModel retained: $($env:E2E_S5_SEED_IMODEL_NAME)",
        "  - retained for evidence/debugging; delete manually through the Hub if desired",
        "    (automatic deletion would remove the evidence rows and the failure diagnostics).",
        "",
        "Session restore / next-run login cost:",
        "  - auth.setup refreshes the session, which ROTATES the Hub refresh token.",
        "  - this runner restores the pre-run session file afterwards, so the restored",
        "    refresh token is stale; the next invocation's refresh may 401 and fall back to",
        "    ONE /auth/email/login (Hub login bucket 5/15min per IP+email). This is expected;",
        "    do not run more often than the login quota allows.",
        "",
        "Residual V1 wire (not migrated by this pilot):",
        "  - sketch-face-projection.spec.ts, sketch-use.spec.ts, sketch-use-face.spec.ts",
        "    still use insertSketch/updateSketch.",
        "  - updateSketchConstraint remains on the V1 wire for other specs.",
        "  - intro/use remain blocked by S4d/regions.",
        "",
        "External stack teardown (operator step; the runner never starts/stops Docker, the MS or the proxy):",
        "  - stop the candidate modeling-server host process and its SolverWorkerMain child",
        "  - stop the local TCP proxy used for the E2E_* URLs (if any)",
        "  - verify the live stack containers captured above are still running",
        "  - project: $($env:E2E_S5_SEED_PROJECT_NAME) / iModel: $($env:E2E_S5_SEED_IMODEL_NAME)"
    )
    Set-Content -LiteralPath $gatesPath -Encoding utf8 -Value @(
        "Operator-declared candidate MS launch profile (source: the run invocation at $Stamp;",
        "this runner does NOT introspect another process's environment):",
        "  commit-sha=$CommitSha",
        "  shared-LubanFeatureRpcInterface-interfaceVersion=$SharedInterfaceVersion",
        "  NODE_ENV=production",
        "  RPC_SKETCH_V2_MODE=enforce",
        "  RPC_V2_FIELDS_MODE=enforce",
        "  SKETCH_V2_CREATE=on",
        "  SKETCH_V2_DELETE=on",
        "  SKETCH_V2_OUTPUT_RPC=on",
        "  SKETCH_V2_OUTPUT_MODE=enforce",
        "  SKETCH_V2_FEATURE_CONSUME=on",
        "  SKETCH_V2_DIMENSION_EXPRESSION=enforce",
        "  SKETCH_V2_SOLVER_MODE=worker",
        "  SKETCH_V2_SHARED_VERTEX_REGIONS=enforce",
        "  SKETCH_OUTPUT_RECORD_V105_ENABLED=true",
        "  SKETCH_V2_OUTPUT_UNDO_GROUP=on",
        "  SKETCH_V2_RELATIONS=on",
        "  NAMING_V2_ENABLED=true",
        "  LUBAN_SOLVER_PROFILE=local-lan",
        "  LUBAN_SOLVER_MODE=worker",
        "  LUBAN_SLVS_NODE=<candidate>\native\slvs\build\Release\slvs.node",
        "  LUBAN_COMMAND_JOURNAL_HIGH_WATER_DIR=<fresh empty dir>",
        "ms-health=$msHealthBefore"
    )
    Protect-Evidence -Path $envPath
    Protect-Evidence -Path $teardownPath
    Protect-Evidence -Path $gatesPath
} catch {
    $runError = $_
    $runExit = 1
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    if ($null -ne $sessionBackup) {
        [System.IO.File]::WriteAllBytes($SessionFile, $sessionBackup)
    } elseif (Test-Path -LiteralPath $SessionFile) {
        Remove-Item -LiteralPath $SessionFile -Force
    }
}

Write-Host ''
Write-Host "exit=$runExit evidence=$OutDir" -ForegroundColor $(if ($runExit -eq 0) { 'Green' } else { 'Red' })
if ($null -ne $runError) { exit 1 }
if ($runExit -ne 0) { exit 1 }
exit 0
