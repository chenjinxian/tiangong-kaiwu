# ============================================================
# e2e-sketch-v2-conic-tool.ps1 — checked-in runner for the C13-W1
# `Sketch.Conic` true-stack UI e2e (test-only, 2026-12-09).
#
# It starts ITS OWN Vite server on SKETCH_V2_CONIC_WEB_PORT (default 15314)
# with explicit VITE_SKETCH_V2_MODE=enforce / VITE_SKETCH_V2_EDITOR=enforce
# flags via luban-cad/apps/web/playwright.sketch-v2-conic-tool.config.ts. It
# never reuses the live :5300 dev server, another mode's server, or the
# B01/AG1 spec ports, and it never starts/stops Docker or the live stack.
#
# The enforce build registers `Sketch.Conic` through the product's build-time
# VITE_SKETCH_V2_EDITOR gate; the spec asserts that product registration is
# active and that the sketchConic capability stays gated (registration is not
# enablement). The test page only adds instrumentation through the existing
# VITE_E2E_HOOKS bridge. Product defaults outside the enforce test build stay
# off.
#
# PREREQUISITES
#   1. An isolated stack is running (Hub/MS/Azurite/WA, isolated ports and
#      volumes). Point the E2E_* variables at it. The script refuses the live
#      defaults (Hub :5400, MS :5401, WA :5402, Azurite :10500).
#   2. The isolated web origin MUST be http://127.0.0.1:<port>; the isolated
#      Hub/MS must accept it.
#   3. The isolated modeling-server must run with:
#        RPC_SKETCH_V2_MODE=enforce
#        RPC_V2_FIELDS_MODE=enforce
#        SKETCH_V2_SOLVER_MODE=worker
#        SKETCH_OUTPUT_RECORD_V105_ENABLED=true (1.0.5 target; implies naming v2)
#        NAMING_V2_ENABLED=true
#        SKETCH_V2_OUTPUT_MODE=enforce
#      and the fixture must be a real LubanCAD 1.0.5 greenfield v2-sketch iModel
#      (E2E_SKETCH_V2_FIXTURE) produced by the private backend product code.
#   4. IMODELHUB_API_KEY (or AGENT_API_KEY) must match the isolated WA's internal
#      key so `resetFixtureImodel` can ask WA to convert the .bim baseline.
#   5. The run uses a NEW isolated Hub project name by default
#      (`E2E Sketch V2 Conic Tool <stamp>`) and a NEW evidence directory.
#
# Example (isolated stack):
#   $env:E2E_HUB_URL          = 'http://127.0.0.1:<isolated-hub>'
#   $env:E2E_MS_URL           = 'http://127.0.0.1:<isolated-ms>'
#   $env:E2E_WA_URL           = 'http://127.0.0.1:<isolated-wa>'
#   $env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:<isolated-azurite>'
#   $env:E2E_SKETCH_V2_FIXTURE = '<temp>\c13-conic-20261209\fixtures\c13-conic-1.0.5.bim'
#   $env:E2E_SKETCH_V2_SCOPE_ID = 'c13-conic-e2e-scope-20261209'
#   $env:E2E_SKETCH_V2_MANIFEST = '<temp>\c13-conic-20261209\fixtures\c13-conic-1.0.5.manifest.json'
#   $env:IMODELHUB_API_KEY = '<isolated WA agent key>'
#   $env:E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD = isolated Hub admin
#   powershell -NoProfile -File scripts/e2e-sketch-v2-conic-tool.ps1
#
# Optional undo cells (product default stays off):
#   SKETCH_V2_CONIC_UNDO=on        grouped one-undo (isolated MS SKETCH_V2_OUTPUT_UNDO_GROUP=on)
#   SKETCH_V2_CONIC_UNDO=baseline  flag-off two-step baseline (isolated MS flag off)
# The runner cross-checks the mode against SKETCH_V2_STACK_STATE when provided.
#
# Evidence: JSON + sanitized log + screenshots under -OutDir
# (default %TEMP%\sketch-v2-conic-tool-e2e-<timestamp>). Tokens and absolute
# paths are redacted in text evidence. auth.setup's session file is restored to
# its pre-run bytes (if it existed) so no isolated-stack token is left behind.
#
# This runner does not commit, publish or change product code.
# ============================================================
[CmdletBinding()]
param(
    [string]$OutDir = '',
    [int]$WebPort = 15314
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "sketch-v2-conic-tool-e2e-$Stamp"
}
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Fail([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

# --- 0. fail closed on missing/live endpoints -------------------------------
foreach ($name in @('E2E_HUB_URL', 'E2E_MS_URL', 'E2E_AZURITE_ENDPOINT', 'E2E_WA_URL')) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        Fail "$name is required; point it at the isolated stack (never live defaults). See the header of this script."
    }
}
foreach ($name in @('E2E_SKETCH_V2_FIXTURE', 'E2E_SKETCH_V2_SCOPE_ID')) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        Fail "$name is required (real 1.0.5 greenfield v2-sketch fixture + its Part Studio scope id)."
    }
}
$fixturePath = [Environment]::GetEnvironmentVariable('E2E_SKETCH_V2_FIXTURE')
if (-not (Test-Path -LiteralPath $fixturePath)) {
    Fail "E2E_SKETCH_V2_FIXTURE does not exist: $fixturePath"
}

$liveChecks = @(
    @{ Name = 'E2E_HUB_URL'; Port = 5400 },
    @{ Name = 'E2E_MS_URL'; Port = 5401 },
    @{ Name = 'E2E_WA_URL'; Port = 5402 },
    @{ Name = 'E2E_AZURITE_ENDPOINT'; Port = 10500 }
)
foreach ($check in $liveChecks) {
    $raw = [Environment]::GetEnvironmentVariable($check.Name)
    if ([string]::IsNullOrWhiteSpace($raw)) { continue }
    try { $uri = [Uri]$raw } catch { Fail "$($check.Name) is not a valid URL" }
    if (($uri.Host -eq '127.0.0.1' -or $uri.Host -eq 'localhost') -and $uri.Port -eq $check.Port) {
        Fail "$($check.Name) points at the live stack port $($check.Port); refusing to run. Use isolated ports."
    }
}

# --- 0b. optional undo cells: mode must match the isolated MS undo-group flag --
#   SKETCH_V2_CONIC_UNDO=on       -> grouped one-undo (MS SKETCH_V2_OUTPUT_UNDO_GROUP=on)
#   SKETCH_V2_CONIC_UNDO=baseline -> flag-off two-step undo baseline (flag must be off)
if (-not [string]::IsNullOrWhiteSpace($env:SKETCH_V2_CONIC_UNDO) -and
    -not [string]::IsNullOrWhiteSpace($env:SKETCH_V2_STACK_STATE) -and
    (Test-Path -LiteralPath $env:SKETCH_V2_STACK_STATE)) {
    try {
        $stackForUndo = Get-Content -LiteralPath $env:SKETCH_V2_STACK_STATE -Raw | ConvertFrom-Json
        $undoGroupForRun = [string]$stackForUndo.flags.SKETCH_V2_OUTPUT_UNDO_GROUP
        if ($env:SKETCH_V2_CONIC_UNDO -eq 'on' -and $undoGroupForRun -ne 'on') {
            Fail 'SKETCH_V2_CONIC_UNDO=on requires the isolated MS SKETCH_V2_OUTPUT_UNDO_GROUP=on (start the harness with C13_UNDO_GROUP=on).'
        }
        if ($env:SKETCH_V2_CONIC_UNDO -eq 'baseline' -and $undoGroupForRun -eq 'on') {
            Fail 'SKETCH_V2_CONIC_UNDO=baseline requires the isolated MS SKETCH_V2_OUTPUT_UNDO_GROUP=off (do not start the harness with C13_UNDO_GROUP=on).'
        }
        if ($env:SKETCH_V2_CONIC_UNDO -notin @('on', 'baseline')) {
            Fail "SKETCH_V2_CONIC_UNDO must be 'on', 'baseline', or unset (got $($env:SKETCH_V2_CONIC_UNDO))."
        }
    } catch {
        Fail "could not verify SKETCH_V2_OUTPUT_UNDO_GROUP from SKETCH_V2_STACK_STATE: $($_.Exception.Message)"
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

# Default seed user for the isolated Hub if the caller did not override it.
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

# Fixture manifest cross-checks (optional but recommended).
if (-not [string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_MANIFEST) -and
    (Test-Path -LiteralPath $env:E2E_SKETCH_V2_MANIFEST)) {
    $manifest = Get-Content -LiteralPath $env:E2E_SKETCH_V2_MANIFEST -Raw | ConvertFrom-Json
    if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_SKETCH_ELEMENT_ID)) { $env:E2E_SKETCH_V2_SKETCH_ELEMENT_ID = [string]$manifest.sketchElementId }
    if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_SKETCH_ID)) { $env:E2E_SKETCH_V2_SKETCH_ID = [string]$manifest.sketchId }
    if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_DESIGN_HASH)) { $env:E2E_SKETCH_V2_DESIGN_HASH = [string]$manifest.designHash }
    if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_JOURNAL_SEQ)) { $env:E2E_SKETCH_V2_JOURNAL_SEQ = [string]$manifest.journalSeq }
}

# auth.setup only logs in; the spec resets the fixture iModel itself.
$env:E2E_SKIP_SEED_RESET = '1'
$env:SKETCH_V2_E2E_MODE = 'enforce'
if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_CONIC_PROJECT_NAME)) {
    $env:E2E_SKETCH_V2_CONIC_PROJECT_NAME = "E2E Sketch V2 Conic Tool $Stamp"
}
$env:SKETCH_V2_CONIC_WEB_PORT = [string]$WebPort
$shotDir = Join-Path $OutDir 'shots'
$env:SKETCH_V2_CONIC_SHOT_DIR = $shotDir
$env:SKETCH_V2_CONIC_JSON_OUTPUT = Join-Path $OutDir 'conic-enforce.json'
$env:SKETCH_V2_CONIC_OUTPUT_DIR = Join-Path $OutDir 'artifacts-conic'

# --- 1. session file preservation -------------------------------------------
$sessionBackup = $null
if (Test-Path -LiteralPath $SessionFile) {
    $sessionBackup = [System.IO.File]::ReadAllBytes($SessionFile)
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

# --- 2. sanitizer ------------------------------------------------------------
function Protect-Evidence([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $text = [System.IO.File]::ReadAllText($Path, $utf8)
    if ($null -eq $text) { return }

    $text = [regex]::Replace($text, 'eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}', '<redacted-jwt>')
    $text = [regex]::Replace($text, '(?i)(authorization\s*[:=]\s*bearer\s+)[^\s"''\\]+', '$1<redacted>')
    $text = [regex]::Replace($text, '(?i)((?:access[_-]?token|refresh[_-]?token|token|api[_-]?key|password)\s*[=:]\s*["'']?)[A-Za-z0-9._~+/=-]{8,}', '$1<redacted>')

    $replacements = [ordered]@{
        ($RepoRoot) = '<repo>'
        ($RepoRoot.Replace('\', '/')) = '<repo>'
        ($RepoRoot.Replace('\', '\\')) = '<repo>'
        ($env:TEMP) = '<temp>'
        ($env:TEMP.Replace('\', '/')) = '<temp>'
        ($env:TEMP.Replace('\', '\\')) = '<temp>'
        ($env:USERPROFILE) = '<user>'
        ($env:USERPROFILE.Replace('\', '/')) = '<user>'
        ($env:USERPROFILE.Replace('\', '\\')) = '<user>'
        ($fixturePath) = '<fixture>'
        ($fixturePath.Replace('\', '/')) = '<fixture>'
        ($fixturePath.Replace('\', '\\')) = '<fixture>'
    }
    foreach ($pair in $replacements.GetEnumerator()) {
        if (-not [string]::IsNullOrWhiteSpace($pair.Key)) {
            $text = $text.Replace($pair.Key, $pair.Value)
        }
    }
    $text = [regex]::Replace($text, '(?i)D:[\\/]+Github[\\/]+[^\\/\s"'']+', '<workspace>')
    $text = [regex]::Replace($text, '(?i)C:\\Users\\[^\\\s"'']+', '<user>')
    [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

# --- 3. run -----------------------------------------------------------------
if (-not (Wait-PortFree -Port $WebPort -TimeoutSeconds 30)) {
    Fail "port $WebPort is still occupied; refusing to start the sketch v2 conic tool server"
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
$dockerBefore = Get-DockerSnapshot

$rawLog = Join-Path $OutDir 'conic-enforce.raw.log'
$log = Join-Path $OutDir 'conic-enforce.log'
Write-Host "=== sketch-v2 conic tool e2e (web :$WebPort) ===" -ForegroundColor Cyan

Push-Location $WebDir
try {
    $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.sketch-v2-conic-tool.config.ts > "' +
        $rawLog + '" 2>&1'
    & cmd.exe /d /s /c $cmdLine
    $exit = $LASTEXITCODE
} finally {
    Pop-Location
}

Protect-Evidence -Path $rawLog
Move-Item -LiteralPath $rawLog -Destination $log -Force
Protect-Evidence -Path $env:SKETCH_V2_CONIC_JSON_OUTPUT

# --- 4. cleanup / restore ---------------------------------------------------
$artifactDir = $env:SKETCH_V2_CONIC_OUTPUT_DIR
if (Test-Path -LiteralPath $artifactDir) {
    if ($exit -eq 0) {
        Remove-Item -LiteralPath $artifactDir -Recurse -Force
    } else {
        # Keep Playwright error-context for diagnosis on failure; sanitize text evidence.
        Get-ChildItem -LiteralPath $artifactDir -Recurse -File |
            Where-Object { $_.Extension -in @('.md', '.txt', '.log', '.json') } |
            ForEach-Object { Protect-Evidence -Path $_.FullName }
    }
}

# Runner-level evidence: exact flags, MS health, Docker non-interference.
$dockerAfter = Get-DockerSnapshot
$dockerUnchanged = (($dockerBefore -join "`n") -eq ($dockerAfter -join "`n"))
$msHealth = 'unavailable'
try {
    $msHealth = (Invoke-RestMethod -Uri "$($env:E2E_MS_URL)/health" -TimeoutSec 10 -ErrorAction Stop) |
        ConvertTo-Json -Compress -Depth 6
} catch {
    $msHealth = "unavailable: $($_.Exception.Message)"
}
$envPath = Join-Path $OutDir 'runner-environment.txt'
$teardownPath = Join-Path $OutDir 'teardown.txt'
$shotFiles = @()
if (Test-Path -LiteralPath $shotDir) {
    $shotFiles = @(Get-ChildItem -LiteralPath $shotDir -File | Select-Object -ExpandProperty Name)
}
$undoGroupFlag = 'unknown'
if (-not [string]::IsNullOrWhiteSpace($env:SKETCH_V2_STACK_STATE) -and
    (Test-Path -LiteralPath $env:SKETCH_V2_STACK_STATE)) {
    try {
        $stackForEvidence = Get-Content -LiteralPath $env:SKETCH_V2_STACK_STATE -Raw | ConvertFrom-Json
        $undoGroupFlag = [string]$stackForEvidence.flags.SKETCH_V2_OUTPUT_UNDO_GROUP
    } catch {
        $undoGroupFlag = 'unreadable'
    }
}
Set-Content -LiteralPath $envPath -Encoding utf8 -Value @(
    "sketch-v2 conic tool e2e runner evidence ($Stamp)",
    "SKETCH_V2_E2E_MODE=enforce",
    "VITE_SKETCH_V2_MODE=enforce",
    "VITE_SKETCH_V2_EDITOR=enforce",
    "product Sketch.Conic registration=enforce-gated (VITE_SKETCH_V2_EDITOR=enforce; capability stays gated)",
    "sketchConic capability=gated",
    "SKETCH_V2_CONIC_UNDO=$($env:SKETCH_V2_CONIC_UNDO)",
    "isolated-SKETCH_V2_OUTPUT_UNDO_GROUP=$undoGroupFlag",
    "E2E_SKETCH_V2_CONIC_PROJECT_NAME=$($env:E2E_SKETCH_V2_CONIC_PROJECT_NAME)",
    "SKETCH_V2_CONIC_WEB_PORT=$WebPort",
    "E2E_MS_URL=$($env:E2E_MS_URL)",
    "ms-health=$msHealth",
    "docker-containers-unchanged=$dockerUnchanged",
    "docker-containers-before=$($dockerBefore.Count)",
    "docker-containers-after=$($dockerAfter.Count)",
    "docker-containers=$($dockerAfter -join ';')",
    "screenshots=$($shotFiles -join ';')"
)
Set-Content -LiteralPath $teardownPath -Encoding utf8 -Value @(
    "Runner cleanup (automated):",
    "  - Playwright webServer Vite process stopped (no reuseExistingServer)",
    "  - Playwright auth session file restored to its pre-run bytes",
    "  - run-local Playwright artifacts directory removed on success (kept on failure)",
    "  - screenshots kept under: $shotDir",
    "  - Docker container names/images unchanged: $dockerUnchanged",
    "",
    "External isolated-stack teardown (operator step; the runner never starts/stops Docker):",
    "  - stop the isolated modeling-server host process and its SolverWorkerMain child",
    "  - docker compose -p <isolated-compose-project> ... down -v",
    "  - verify isolated containers/volumes/networks/ports are gone",
    "  - verify the live stack containers captured above are still running",
    "  - project: $($env:E2E_SKETCH_V2_CONIC_PROJECT_NAME)"
)
Protect-Evidence -Path $envPath
Protect-Evidence -Path $teardownPath

# Optional: copy the isolated stack flags (from the C13 harness state) without secrets.
if (-not [string]::IsNullOrWhiteSpace($env:SKETCH_V2_STACK_STATE) -and
    (Test-Path -LiteralPath $env:SKETCH_V2_STACK_STATE)) {
    try {
        $stack = Get-Content -LiteralPath $env:SKETCH_V2_STACK_STATE -Raw | ConvertFrom-Json
        $flagPath = Join-Path $OutDir 'isolated-stack-flags.txt'
        $lines = @("isolated stack flags (from SKETCH_V2_STACK_STATE; no secrets)")
        foreach ($prop in $stack.flags.PSObject.Properties) {
            $lines += "$($prop.Name)=$($prop.Value)"
        }
        Set-Content -LiteralPath $flagPath -Encoding utf8 -Value $lines
        Protect-Evidence -Path $flagPath
    } catch {
        Write-Host "could not copy isolated stack flags: $($_.Exception.Message)" -ForegroundColor Yellow
    }
}

if ($null -ne $sessionBackup) {
    [System.IO.File]::WriteAllBytes($SessionFile, $sessionBackup)
} elseif (Test-Path -LiteralPath $SessionFile) {
    Remove-Item -LiteralPath $SessionFile -Force
}

Write-Host ''
Write-Host "exit=$exit evidence=$OutDir" -ForegroundColor $(if ($exit -eq 0) { 'Green' } else { 'Red' })
if ($exit -ne 0) { exit 1 }
exit 0
