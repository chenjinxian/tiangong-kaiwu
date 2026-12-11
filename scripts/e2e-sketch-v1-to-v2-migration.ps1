# ============================================================
# e2e-sketch-v1-to-v2-migration.ps1 — checked-in runner for the C4 v1→v2
# sketch migration Web HITL UI true-stack e2e (test-only, 2026-12-10).
#
# It starts ITS OWN Vite server on SKETCH_V1_TO_V2_MIGRATION_WEB_PORT (default
# 15330) with explicit build flags via
# luban-cad/apps/web/playwright.sketch-v1-to-v2-migration.config.ts:
#   VITE_SKETCH_V2_MIGRATION_UI=enforce   (the gate under test; product default off)
#   VITE_SKETCH_V2_MODE=enforce           (read the migrated v2 design)
#   VITE_SKETCH_V2_EDITOR=enforce         (v2 tree/display entry)
#   VITE_E2E_HOOKS=true
# It never reuses the live :5300 dev server or a server built for another mode,
# and it never starts/stops Docker or the live stack.
#
# PREREQUISITES
#   1. An isolated stack is already running (Hub/MS/Azurite/WA, isolated 299xx
#      ports and volumes). Point the E2E_* variables at it. The script refuses
#      the live defaults (Hub :5400, MS :5401, WA :5402, Azurite :10500) so a
#      forgotten variable cannot leak the run into the live stack.
#   2. The isolated modeling-server must run with SKETCH_V2_MIGRATION_RPC=on
#      (the only widened gate) and the v2 read/solve/output flags documented in
#      docs/architecture/C4-MIGRATION-RPC-EVIDENCE-2026-12-09.md.
#   3. The fixture is the SYNTHETIC LubanCAD 1.0.5 document produced by the
#      private `scripts/c4-migration-fixture.mts` (mappable / needs-review /
#      recreate-only / already-v2 rows). No real user data is read or migrated.
#   4. E2E_TEST_USER_EMAIL/PASSWORD must identify the isolated Hub admin; they
#      fall back to IMODELHUB_ADMIN_* in the root .env only when set there.
#
# Environment (all required unless noted):
#   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
#   E2E_SKETCH_V2_FIXTURE=<absolute .bim path>
#   E2E_SKETCH_V2_SCOPE_ID=<fixture Part Studio scope id>
#   E2E_C4_MANIFEST=<fixture manifest .json> (optional; fills the ids below)
#   E2E_C4_MAPPABLE_SKETCH_ID, E2E_C4_NEEDS_REVIEW_SKETCH_ID,
#   E2E_C4_RECREATE_ONLY_SKETCH_ID, E2E_C4_ALREADY_V2_SKETCH_ID
#   E2E_C4_ALREADY_V2_DESIGN_HASH (optional; manifest cross-check)
#
# Example (isolated 299xx stack):
#   powershell -NoProfile -File scripts/e2e-sketch-v1-to-v2-migration.ps1
#
# Evidence: JSON + sanitized log under -OutDir
# (default %TEMP%\c4-migration-web-ui-e2e-<timestamp>). Tokens and absolute
# paths are redacted. auth.setup's session file is restored to its pre-run
# bytes (if it existed) so no isolated-stack token is left behind.
#
# This runner does not commit, publish or change product code.
# ============================================================
[CmdletBinding()]
param(
    [string]$OutDir = '',
    [int]$WebPort = 15330
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "c4-migration-web-ui-e2e-$Stamp"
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
if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable('E2E_SKETCH_V2_FIXTURE'))) {
    Fail 'E2E_SKETCH_V2_FIXTURE is required (synthetic LubanCAD 1.0.5 .bim).'
}
$fixturePath = [Environment]::GetEnvironmentVariable('E2E_SKETCH_V2_FIXTURE')
if (-not (Test-Path -LiteralPath $fixturePath)) {
    Fail "E2E_SKETCH_V2_FIXTURE does not exist: $fixturePath"
}

$manifestPath = [Environment]::GetEnvironmentVariable('E2E_C4_MANIFEST')
if (-not [string]::IsNullOrWhiteSpace($manifestPath) -and (Test-Path -LiteralPath $manifestPath)) {
    $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_SCOPE_ID)) { $env:E2E_SKETCH_V2_SCOPE_ID = [string]$manifest.scopeId }
    if ([string]::IsNullOrWhiteSpace($env:E2E_C4_MAPPABLE_SKETCH_ID)) { $env:E2E_C4_MAPPABLE_SKETCH_ID = [string]$manifest.mappableSketchElementId }
    if ([string]::IsNullOrWhiteSpace($env:E2E_C4_NEEDS_REVIEW_SKETCH_ID)) { $env:E2E_C4_NEEDS_REVIEW_SKETCH_ID = [string]$manifest.needsReviewSketchElementId }
    if ([string]::IsNullOrWhiteSpace($env:E2E_C4_RECREATE_ONLY_SKETCH_ID)) { $env:E2E_C4_RECREATE_ONLY_SKETCH_ID = [string]$manifest.recreateOnlySketchElementId }
    if ([string]::IsNullOrWhiteSpace($env:E2E_C4_ALREADY_V2_SKETCH_ID)) { $env:E2E_C4_ALREADY_V2_SKETCH_ID = [string]$manifest.alreadyV2SketchElementId }
    if ([string]::IsNullOrWhiteSpace($env:E2E_C4_ALREADY_V2_DESIGN_HASH)) { $env:E2E_C4_ALREADY_V2_DESIGN_HASH = [string]$manifest.alreadyV2DesignHash }
}
foreach ($name in @(
    'E2E_SKETCH_V2_SCOPE_ID',
    'E2E_C4_MAPPABLE_SKETCH_ID', 'E2E_C4_NEEDS_REVIEW_SKETCH_ID',
    'E2E_C4_RECREATE_ONLY_SKETCH_ID', 'E2E_C4_ALREADY_V2_SKETCH_ID'
)) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        Fail "$name is required (or provide E2E_C4_MANIFEST with the fixture ids)."
    }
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

# Isolated Hub admin (fallback to root .env only if the caller exported it).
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
    Fail 'E2E_TEST_USER_EMAIL/PASSWORD unresolved; set them to the isolated Hub admin.'
}

# auth.setup only logs in; the spec seeds the fixture iModel itself.
$env:E2E_SKIP_SEED_RESET = '1'
$env:SKETCH_V2_E2E_MODE = 'enforce'
$env:SKETCH_V2_MIGRATION_UI = 'enforce'
if ([string]::IsNullOrWhiteSpace($env:E2E_C4_PROJECT_NAME)) {
    # NEW isolated Hub project for this invocation; resetFixtureImodel writes
    # the exact B-model marker and deletes only this project's fixture iModel.
    $env:E2E_C4_PROJECT_NAME = "E2E C4 Migration Web UI $Stamp"
}
if ([string]::IsNullOrWhiteSpace($env:E2E_C4_IMODEL_NAME)) {
    $env:E2E_C4_IMODEL_NAME = 'E2E C4 Migration Web UI Seed'
}
$env:SKETCH_V1_TO_V2_MIGRATION_WEB_PORT = [string]$WebPort
$env:SKETCH_V1_TO_V2_MIGRATION_JSON_OUTPUT = Join-Path $OutDir 'sketch-v1-to-v2-migration.json'
$env:SKETCH_V1_TO_V2_MIGRATION_OUTPUT_DIR = Join-Path $OutDir 'artifacts'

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
    Fail "port $WebPort is still occupied; refusing to start the C4 migration UI server"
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

$rawLog = Join-Path $OutDir 'playwright.raw.log'
$log = Join-Path $OutDir 'playwright.log'
Write-Host "=== C4 migration Web UI e2e (web :$WebPort) ===" -ForegroundColor Cyan

Push-Location $WebDir
try {
    $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.sketch-v1-to-v2-migration.config.ts > "' +
        $rawLog + '" 2>&1'
    & cmd.exe /d /s /c $cmdLine
    $exit = $LASTEXITCODE
} finally {
    Pop-Location
}

Protect-Evidence -Path $rawLog
Move-Item -LiteralPath $rawLog -Destination $log -Force
Protect-Evidence -Path $env:SKETCH_V1_TO_V2_MIGRATION_JSON_OUTPUT

# --- 4. cleanup / restore ---------------------------------------------------
$artifactDir = Join-Path $OutDir 'artifacts'
if (Test-Path -LiteralPath $artifactDir) {
    Remove-Item -LiteralPath $artifactDir -Recurse -Force
}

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
Set-Content -LiteralPath $envPath -Encoding utf8 -Value @(
    "C4 migration Web UI e2e runner evidence ($Stamp)",
    "SKETCH_V2_E2E_MODE=enforce",
    "SKETCH_V2_MIGRATION_UI=enforce (test build only; product default off)",
    "E2E_C4_PROJECT_NAME=$($env:E2E_C4_PROJECT_NAME)",
    "E2E_SKETCH_V2_SCOPE_ID=$($env:E2E_SKETCH_V2_SCOPE_ID)",
    "SKETCH_V1_TO_V2_MIGRATION_WEB_PORT=$WebPort",
    "E2E_MS_URL=$($env:E2E_MS_URL)",
    "ms-health=$msHealth",
    "docker-containers-unchanged=$dockerUnchanged",
    "docker-containers-before=$($dockerBefore.Count)",
    "docker-containers-after=$($dockerAfter.Count)",
    "docker-containers=$($dockerAfter -join ';')"
)
Set-Content -LiteralPath $teardownPath -Encoding utf8 -Value @(
    "Runner cleanup (automated):",
    "  - Playwright webServer Vite process stopped (no reuseExistingServer)",
    "  - Playwright auth session file restored to its pre-run bytes",
    "  - run-local artifacts directory removed",
    "  - Docker container names/images unchanged: $dockerUnchanged",
    "",
    "External isolated-stack teardown (operator step; the runner never starts/stops Docker):",
    "  - stop the isolated modeling-server host process and its SolverWorkerMain child",
    "  - docker compose -p <isolated-compose-project> ... down -v",
    "  - verify isolated containers/volumes/networks/ports are gone",
    "  - verify the live stack containers captured above are still running",
    "  - project: $($env:E2E_C4_PROJECT_NAME)"
)
Protect-Evidence -Path $envPath
Protect-Evidence -Path $teardownPath

if ($null -ne $sessionBackup) {
    [System.IO.File]::WriteAllBytes($SessionFile, $sessionBackup)
} elseif (Test-Path -LiteralPath $SessionFile) {
    Remove-Item -LiteralPath $SessionFile -Force
}

Write-Host ''
Write-Host "exit=$exit evidence=$OutDir" -ForegroundColor $(if ($exit -eq 0) { 'Green' } else { 'Red' })
if ($exit -ne 0) { exit 1 }
exit 0
