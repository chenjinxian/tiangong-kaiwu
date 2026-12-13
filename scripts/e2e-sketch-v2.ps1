# ============================================================
# e2e-sketch-v2.ps1 — checked-in runner for the AG1 sketch v2 RPC/Web
# true-stack e2e (AG1-SKETCH-V2-E2E-2026-12-08).
#
# It starts ITS OWN Vite server on SKETCH_V2_WEB_PORT (default 15312) with
# explicit VITE_SKETCH_V2_MODE / VITE_SKETCH_V2_EDITOR flags via
# luban-cad/apps/web/playwright.sketch-v2.config.ts. It never reuses the live
# :5300 dev server or a server built for another mode, and it never
# starts/stops Docker or the live stack.
#
# PREREQUISITES
#   1. An isolated stack is already running (Hub/MS/Azurite/WA, isolated ports
#      and volumes). Point the E2E_* variables at it. The script refuses the
#      live defaults (Hub :5400, MS :5401, WA :5402, Azurite :10500) so a
#      forgotten variable cannot leak the run into the live stack.
#   2. The isolated web origin MUST be http://127.0.0.1:<port>; Hub
#      ALLOWED_ORIGINS and MS FRONTEND_URL/ALLOWED_ORIGINS must include it.
#   3. The isolated modeling-server must run with:
#        RPC_SKETCH_V2_MODE=enforce
#        SKETCH_V2_SOLVER_MODE=worker
#        SKETCH_OUTPUT_RECORD_V105_ENABLED=true (1.0.5 target; implies naming v2)
#        NAMING_V2_ENABLED=true
#        SKETCH_V2_OUTPUT_MODE=enforce          (output producer, 2nd internal txn)
#      and the fixture document must be a real LubanCAD 1.0.5 v2-sketch iModel
#      (E2E_SKETCH_V2_FIXTURE) produced by the private backend product code.
#   4. The run uses a NEW isolated Hub project name by default
#      (`E2E Sketch V2 Output <stamp>`) and a NEW evidence directory. It never
#      reuses the live stack or the shared e2e seed project.
#   5. `-OutputMode enforce` (default) requires the MS flags above and asserts
#      the SketchOutputRecord/RegionId in ECSql. `-OutputMode off` is a negative
#      control ONLY for a stack started with SKETCH_V2_OUTPUT_MODE=off; it
#      asserts zero output records instead.
#   6. The optional S4f output stale-revision cell requires a TEST-ONLY
#      off-group stack variant: MS `SKETCH_V2_OUTPUT_UNDO_GROUP=off` AND an
#      explicit `SKETCH_V2_E2E_OUTPUT_UNDO_GROUP=off` for this run. The chosen
#      product profile keeps grouping ON (one user undo removes design+output),
#      where a stale output row is unreachable; this runner NEVER defaults or
#      flips that profile. If `SKETCH_V2_E2E_OUTPUT_UNDO_GROUP` is set to
#      anything but `off`, or if a provided SKETCH_V2_STACK_STATE reports the MS
#      is not off, the runner fails closed. Without the explicit off request the
#      spec annotates the cell NOT RUN instead of claiming it.
#
# Example (isolated stack):
#   $env:E2E_HUB_URL          = 'http://127.0.0.1:15400'
#   $env:E2E_MS_URL           = 'http://127.0.0.1:15401'
#   $env:E2E_WA_URL           = 'http://127.0.0.1:15402'
#   $env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:11500'
#   $env:E2E_SKETCH_V2_FIXTURE = '<temp>\sketch-v2-1.0.5.bim'
#   $env:E2E_SKETCH_V2_SCOPE_ID = 'sketch-v2-e2e-scope-20261208'
#   powershell -NoProfile -File scripts/e2e-sketch-v2.ps1
#
# Evidence: JSON + sanitized log under -OutDir
# (default %TEMP%\sketch-v2-e2e-<timestamp>). Tokens and absolute paths are
# redacted. auth.setup's session file is restored to its pre-run bytes (if it
# existed) so no isolated-stack token is left behind.
#
# This runner does not commit, publish or change product code.
# ============================================================
[CmdletBinding()]
param(
    [string]$OutDir = '',
    [int]$WebPort = 15312,
    [ValidateSet('enforce', 'off')]
    [string]$OutputMode = 'enforce'
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "sketch-v2-output-e2e-$Stamp"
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
        Fail "$name is required (real 1.0.5 v2-sketch fixture + its Part Studio scope id)."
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
    if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_LEGACY_PARAMS)) { $env:E2E_SKETCH_V2_LEGACY_PARAMS = [string]$manifest.rawLegacyParams }
}

# --- S4f stale-revision cell: explicit test-only off-group stack variant -----
# The Owner-chosen product profile keeps output undo grouping ON (design+output
# = one user undo); a stale-revision output row is unreachable there. This
# runner never defaults or flips that profile: the reason-matrix cell only runs
# when the caller explicitly opts into an off-group stack with
# SKETCH_V2_E2E_OUTPUT_UNDO_GROUP=off. Any other explicit value fails closed so
# a wrong grouping cannot be silently downgraded to NOT RUN.
$undoGroupEnvRaw = [Environment]::GetEnvironmentVariable('SKETCH_V2_E2E_OUTPUT_UNDO_GROUP')
$undoGroupEnv = if ([string]::IsNullOrWhiteSpace($undoGroupEnvRaw)) { '' } else { $undoGroupEnvRaw.Trim().ToLowerInvariant() }
if (-not [string]::IsNullOrWhiteSpace($undoGroupEnv) -and $undoGroupEnv -ne 'off') {
    Fail ("SKETCH_V2_E2E_OUTPUT_UNDO_GROUP must be 'off' when set (got '$undoGroupEnvRaw'); " +
        "the stale-revision cell requires the test-only off-group stack variant and must not " +
        'silently downgrade a grouped stack. The chosen product profile is ON.')
}
$undoGroupExplicitOff = ($undoGroupEnv -eq 'off')
$staleCellRequested = ($OutputMode -eq 'enforce' -and $undoGroupExplicitOff)
$undoGroupStack = 'unverified'
if (-not [string]::IsNullOrWhiteSpace($env:SKETCH_V2_STACK_STATE)) {
    if (-not (Test-Path -LiteralPath $env:SKETCH_V2_STACK_STATE)) {
        Fail "SKETCH_V2_STACK_STATE does not exist: $($env:SKETCH_V2_STACK_STATE)"
    }
    try {
        $stack = Get-Content -LiteralPath $env:SKETCH_V2_STACK_STATE -Raw | ConvertFrom-Json
        $undoGroupStack = [string]$stack.flags.SKETCH_V2_OUTPUT_UNDO_GROUP
        if ($staleCellRequested -and $undoGroupStack -ne 'off') {
            Fail ("SKETCH_V2_E2E_OUTPUT_UNDO_GROUP=off was requested but SKETCH_V2_STACK_STATE " +
                "reports MS SKETCH_V2_OUTPUT_UNDO_GROUP='$undoGroupStack'; refusing to run the " +
                'stale-revision cell against a grouped stack.')
        }
        if (-not $staleCellRequested -and $undoGroupStack -eq 'off') {
            Write-Host ("WARNING: SKETCH_V2_STACK_STATE reports an off-group MS but the stale cell " +
                'is not requested (output mode or explicit flag); it will be NOT RUN.') -ForegroundColor Yellow
        }
    } catch {
        Fail "could not verify the isolated stack flags from SKETCH_V2_STACK_STATE: $($_.Exception.Message)"
    }
} elseif ($staleCellRequested) {
    Write-Host ('WARNING: SKETCH_V2_E2E_OUTPUT_UNDO_GROUP=off requested but ' +
        'SKETCH_V2_STACK_STATE is not provided; the MS grouping is unverified (the spec cell ' +
        'still requires the MS itself to be off).') -ForegroundColor Yellow
}

# auth.setup only logs in; the spec resets the fixture iModel itself.
$env:E2E_SKIP_SEED_RESET = '1'
$env:SKETCH_V2_E2E_MODE = 'enforce'
$env:SKETCH_V2_E2E_OUTPUT = $OutputMode
if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_PROJECT_NAME)) {
    # NEW isolated Hub project for this invocation; resetFixtureImodel writes
    # the exact B-model marker and deletes only this project's fixture iModel.
    $env:E2E_SKETCH_V2_PROJECT_NAME = "E2E Sketch V2 Output $Stamp"
}
$env:SKETCH_V2_WEB_PORT = [string]$WebPort
$evidenceName = if ($OutputMode -eq 'enforce') { 'output-enforce' } else { 'output-off' }
$env:SKETCH_V2_JSON_OUTPUT = Join-Path $OutDir "$evidenceName.json"
$env:SKETCH_V2_OUTPUT_DIR = Join-Path $OutDir "artifacts-$OutputMode"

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
    Fail "port $WebPort is still occupied; refusing to start the sketch v2 server"
}

function Get-DockerSnapshot {
    $docker = Get-Command docker -ErrorAction SilentlyContinue
    if ($null -eq $docker) { return @() }
    try {
        # Names + image only: uptime/health status strings change every second and
        # are not evidence of container replacement.
        return @(& docker ps --format '{{.Names}}|{{.Image}}' 2>$null | Sort-Object)
    } catch {
        return @()
    }
}
# Non-interference proof: this runner only starts/stops its own Vite server.
$dockerBefore = Get-DockerSnapshot

$rawLog = Join-Path $OutDir "$evidenceName.raw.log"
$log = Join-Path $OutDir "$evidenceName.log"
Write-Host "=== sketch-v2 e2e output=$OutputMode (web :$WebPort) ===" -ForegroundColor Cyan

Push-Location $WebDir
try {
    $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.sketch-v2.config.ts > "' +
        $rawLog + '" 2>&1'
    & cmd.exe /d /s /c $cmdLine
    $exit = $LASTEXITCODE
} finally {
    Pop-Location
}

Protect-Evidence -Path $rawLog
Move-Item -LiteralPath $rawLog -Destination $log -Force
Protect-Evidence -Path $env:SKETCH_V2_JSON_OUTPUT

# --- 4. cleanup / restore ---------------------------------------------------
$artifactDir = Join-Path $OutDir "artifacts-$OutputMode"
if (Test-Path -LiteralPath $artifactDir) {
    Remove-Item -LiteralPath $artifactDir -Recurse -Force
}

# Runner-level evidence: exact flags, MS health, and Docker non-interference.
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
    "sketch-v2 output e2e runner evidence ($Stamp)",
    "SKETCH_V2_E2E_MODE=enforce",
    "SKETCH_V2_E2E_OUTPUT=$OutputMode",
    "SKETCH_V2_E2E_OUTPUT_UNDO_GROUP=$(if ($undoGroupExplicitOff) { 'off' } else { '(unset)' })",
    "SKETCH_V2_STACK_STATE_UNDO_GROUP=$undoGroupStack",
    "stale-revision-cell=$(if ($OutputMode -ne 'enforce') { 'NOT RUN (SKETCH_V2_E2E_OUTPUT != enforce)' } elseif ($undoGroupExplicitOff) { 'requested (test-only off-group stack variant)' } else { 'NOT RUN (explicit SKETCH_V2_E2E_OUTPUT_UNDO_GROUP=off not set)' })",
    "E2E_SKETCH_V2_PROJECT_NAME=$($env:E2E_SKETCH_V2_PROJECT_NAME)",
    "SKETCH_V2_WEB_PORT=$WebPort",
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
    "  - project: $($env:E2E_SKETCH_V2_PROJECT_NAME)"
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
