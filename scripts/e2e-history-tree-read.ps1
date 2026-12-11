# ============================================================
# e2e-history-tree-read.ps1 — checked-in runner for the AF-2 W4
# history-tree-read true-stack e2e (Owner 2026-12-11; default-off diagnostics).
#
# It starts ITS OWN Vite server on HISTORY_TREE_READ_WEB_PORT (default 15334)
# with explicit VITE_* flags via
# luban-cad/apps/web/playwright.history-tree-read.config.ts. It never reuses
# the live :5300 dev server, never reuses a server built for another mode, and
# never starts/stops Docker or the live stack.
#
# MODES
#   -WebMode off      -> VITE_HISTORY_TREE_READ_MODE=off; asserts the hidden
#                        diagnostics panel never renders and no getHistoryTree
#                        WS frame is emitted.
#   -WebMode shadow   -> VITE_HISTORY_TREE_READ_MODE=shadow; the spec drives the
#                        panel through the page's own /ipc session.
#   -Expect disabled  -> backend AF-2 read surface is default-off; expect
#                        data-code=history/read-disabled (default).
#   -Expect unavailable -> backend on; expect data-code=history/read-unavailable
#                        plus data-reason=canonical-history-base-unavailable.
#                        Requires -WebMode shadow.
#
# PREREQUISITES
#   1. An isolated stack is already running (Hub/MS/WA/Azurite, isolated ports
#      and volumes). This script never starts, stops or touches Docker/MS.
#   2. Point E2E_HUB_URL / E2E_MS_URL / E2E_WA_URL / E2E_AZURITE_ENDPOINT at it.
#      The script refuses the live ports (5300/5400/5401/5402/10500) and a set
#      PLAYWRIGHT_BASE_URL so a forgotten variable cannot leak the run into the
#      live stack.
#   3. The isolated web origin MUST be http://127.0.0.1:<port>; Hub
#      ALLOWED_ORIGINS and MS FRONTEND_URL/ALLOWED_ORIGINS must include it.
#   4. The backend's AF-2 history-tree read surface must be default-off (or on
#      for -Expect unavailable), per its own isolated-stack setup. W4 never
#      enables typed rows/base; both modes are explicit unavailable/disabled
#      evidence only.
#
# FIXTURE
#   Default: the spec resets the B seed (E2E B 项目 / E2E B Seed), opens it once
#   to create the default Part Studio scope, flushes the baseline changeset,
#   then navigates to ?model=<scopeId>&historyTreeDiagnostics=1.
#   Fixed fixture: set all three of E2E_HISTORY_TREE_READ_ITWIN_ID /
#   _IMODEL_ID / _SCOPE_ID to an already-seeded B-marked document and scope.
#   Partial sets are rejected.
#
# Example (isolated stack):
#   $env:E2E_HUB_URL          = 'http://127.0.0.1:15400'
#   $env:E2E_MS_URL           = 'http://127.0.0.1:15401'
#   $env:E2E_WA_URL           = 'http://127.0.0.1:15402'
#   $env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:11500'
#   powershell -NoProfile -File scripts/e2e-history-tree-read.ps1 -WebMode off
#   powershell -NoProfile -File scripts/e2e-history-tree-read.ps1 -WebMode shadow
#   powershell -NoProfile -File scripts/e2e-history-tree-read.ps1 -WebMode shadow -Expect unavailable
#
# Evidence: JSON + sanitized log under -OutDir (default
# %TEMP%\history-tree-read-<mode>-<expect>-<timestamp>). Tokens and
# repo/private/temp absolute paths are redacted. auth.setup's session file is
# restored to its pre-run bytes (if it existed) so no isolated-stack token is
# left behind.
#
# This runner does not commit, publish or change product code.
# ============================================================
[CmdletBinding()]
param(
    [ValidateSet('off', 'shadow')]
    [string]$WebMode = 'shadow',
    [string]$Expect = '',
    [string]$OutDir = '',
    [int]$WebPort = 15334
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'

function Fail([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

if (-not [string]::IsNullOrWhiteSpace($Expect) -and $Expect -notin @('disabled', 'unavailable')) {
    Fail "-Expect must be disabled|unavailable (got '$Expect')"
}
if ($Expect -eq 'unavailable' -and $WebMode -ne 'shadow') {
    Fail '-Expect unavailable requires -WebMode shadow (the off build never reads)'
}

$livePorts = @(5300, 5400, 5401, 5402, 10500)
if ($livePorts -contains $WebPort) {
    Fail "WebPort $WebPort is a live-stack port; refusing to start the isolated web server"
}
if (-not [string]::IsNullOrWhiteSpace($env:PLAYWRIGHT_BASE_URL)) {
    Fail 'PLAYWRIGHT_BASE_URL is set; this runner must start its own isolated Vite server and cannot target an external base URL'
}

$expectLabel = if ([string]::IsNullOrWhiteSpace($Expect)) { 'default' } else { $Expect }
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "history-tree-read-$WebMode-$expectLabel-$Stamp"
}
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# --- 0. fail closed on missing/live endpoints -------------------------------
foreach ($name in @('E2E_HUB_URL', 'E2E_MS_URL', 'E2E_WA_URL', 'E2E_AZURITE_ENDPOINT')) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        Fail "$name is required; point it at the isolated stack (never live defaults). See the header of this script."
    }
}

foreach ($name in @('E2E_HUB_URL', 'E2E_MS_URL', 'E2E_WA_URL', 'E2E_AZURITE_ENDPOINT')) {
    $raw = [Environment]::GetEnvironmentVariable($name)
    try { $uri = [Uri]$raw } catch { Fail "$name is not a valid URL" }
    if ($livePorts -contains $uri.Port) {
        Fail "$name points at live-stack port $($uri.Port); refusing to run. Use isolated ports."
    }
}

# Optional fixed fixture: all three ids or none (partial sets are ambiguous).
$fixtureVars = @(
    'E2E_HISTORY_TREE_READ_ITWIN_ID',
    'E2E_HISTORY_TREE_READ_IMODEL_ID',
    'E2E_HISTORY_TREE_READ_SCOPE_ID'
)
$fixtureSet = 0
foreach ($name in $fixtureVars) {
    if (-not [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        $fixtureSet += 1
    }
}
if ($fixtureSet -ne 0 -and $fixtureSet -ne 3) {
    Fail 'E2E_HISTORY_TREE_READ_ITWIN_ID/_IMODEL_ID/_SCOPE_ID must be set together (or all omitted)'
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
# The isolated Hub seeds the admin account from the root .env; using the same
# values keeps the runner reproducible without printing secrets.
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

# auth.setup only logs in; this spec resets/selects the B fixture itself.
$env:E2E_SKIP_SEED_RESET = '1'
# Dedicated-suite marker (also set by the Playwright config): keeps this spec
# skipped in the ordinary e2e suite even if a mode variable leaks into the shell.
$env:E2E_HISTORY_TREE_READ_SUITE = '1'
$env:E2E_HISTORY_TREE_READ_WEB_MODE = $WebMode
$env:E2E_HISTORY_TREE_READ_EXPECT = $Expect
$env:HISTORY_TREE_READ_WEB_PORT = [string]$WebPort
$env:HISTORY_TREE_READ_JSON_OUTPUT = Join-Path $OutDir "$WebMode-$expectLabel.json"
$env:HISTORY_TREE_READ_OUTPUT_DIR = Join-Path $OutDir "artifacts-$WebMode-$expectLabel"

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
    # Explicit UTF-8 (no BOM). Windows PowerShell 5.1 Get-Content defaults to
    # ANSI when the file has no BOM, which corrupts Playwright JSON.
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $text = [System.IO.File]::ReadAllText($Path, $utf8)
    if ($null -eq $text) { return }

    # JWT / bearer / token query values.
    $text = [regex]::Replace($text, 'eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}', '<redacted-jwt>')
    $text = [regex]::Replace($text, '(?i)(authorization\s*[:=]\s*bearer\s+)[^\s"''\\]+', '$1<redacted>')
    $text = [regex]::Replace($text, '(?i)((?:access[_-]?token|refresh[_-]?token|token|api[_-]?key|password)\s*[=:]\s*["'']?)[A-Za-z0-9._~+/=-]{8,}', '$1<redacted>')

    # Absolute paths (raw, JSON-escaped and forward-slash forms).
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
    }
    foreach ($pair in $replacements.GetEnumerator()) {
        if (-not [string]::IsNullOrWhiteSpace($pair.Key)) {
            $text = $text.Replace($pair.Key, $pair.Value)
        }
    }
    # Redact any workspace path under a Windows user profile / drive checkout
    # (covers the private backend checkout without hard-coding its path).
    $text = [regex]::Replace($text, '(?i)D:[\\/]+Github[\\/]+[^\\/\s"'']+', '<workspace>')
    $text = [regex]::Replace($text, '(?i)C:\\Users\\[^\\\s"'']+', '<user>')
    [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

# --- 3. run -----------------------------------------------------------------
if (-not (Wait-PortFree -Port $WebPort -TimeoutSeconds 30)) {
    Fail "port $WebPort is still occupied; refusing to start the '$WebMode' server"
}

$rawLog = Join-Path $OutDir "$WebMode-$expectLabel.raw.log"
$log = Join-Path $OutDir "$WebMode-$expectLabel.log"
Write-Host "=== history-tree-read e2e webMode=$WebMode expect=$expectLabel (web :$WebPort) ===" -ForegroundColor Cyan

Push-Location $WebDir
try {
    # cmd.exe redirection avoids Windows PowerShell 5.1 wrapping native
    # stderr lines in NativeCommandError (which would abort under
    # $ErrorActionPreference='Stop' on harmless WebServer warnings).
    $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.history-tree-read.config.ts > "' +
        $rawLog + '" 2>&1'
    & cmd.exe /d /s /c $cmdLine
    $exit = $LASTEXITCODE
} finally {
    Pop-Location
}

Protect-Evidence -Path $rawLog
Move-Item -LiteralPath $rawLog -Destination $log -Force
Protect-Evidence -Path $env:HISTORY_TREE_READ_JSON_OUTPUT

# --- 4. cleanup / restore ---------------------------------------------------
$artifactDir = Join-Path $OutDir "artifacts-$WebMode-$expectLabel"
if (Test-Path -LiteralPath $artifactDir) {
    Remove-Item -LiteralPath $artifactDir -Recurse -Force
}

if ($null -ne $sessionBackup) {
    [System.IO.File]::WriteAllBytes($SessionFile, $sessionBackup)
} elseif (Test-Path -LiteralPath $SessionFile) {
    Remove-Item -LiteralPath $SessionFile -Force
}

Write-Host ''
Write-Host "exit=$exit webMode=$WebMode expect=$expectLabel evidence=$OutDir" -ForegroundColor $(if ($exit -eq 0) { 'Green' } else { 'Red' })
if ($exit -ne 0) { exit 1 }
exit 0
