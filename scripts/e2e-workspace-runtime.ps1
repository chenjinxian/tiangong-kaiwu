# ============================================================
# e2e-workspace-runtime.ps1 — checked-in three-mode runner for the
# typed workspace/selection runtime e2e (AIRR §7.3 E-01..E-07).
#
# Modes:
#   on      -> VITE_TYPED_TABS_MODE=dual, SESSION_HOST=shadow,
#              SELECTION_REF=shadow, COMMAND_REGISTRY=shadow
#   off     -> off/off/legacy/off
#   invalid -> arbitrary invalid strings + enforce (conservative fallback)
#
# Each mode starts its OWN Vite server on WORKSPACE_RUNTIME_WEB_PORT
# (default 15300) with explicit VITE_* flags via
# luban-cad/apps/web/playwright.workspace-runtime.config.ts. It never reuses
# the live :5300 dev server or a server built for another mode.
#
# -TestMatch selects one checked-in Playwright spec regex (for example the G3
# gate specs). It is passed to Playwright unchanged and overrides the default
# workspace-runtime / -IncludeN3B selection:
#   -TestMatch 'n3-native-gate-positive\.spec\.ts$'
#   -TestMatch 'n3-native-gate-mismatch\.spec\.ts$'
# The native-gate specs additionally require the MS process to run with
# scripts/e2e-native-addon-instrumentation.cjs and N3C_NATIVE_COUNTER_FILE;
# the addon path itself is supplied per isolated run, never checked in.
#
# PREREQUISITES
#   1. An isolated stack is already running (Hub/MS/Postgres/Azurite/WA).
#      This script never starts, stops or touches Docker/the live stack.
#   2. Point the E2E_* variables at the isolated stack. The script refuses
#      live defaults (Hub :5400, MS :5401, WA :5402, Azurite :10500) so a
#      forgotten variable cannot leak the run into the live stack.
#   3. The isolated web origin MUST be http://127.0.0.1:<port> and MS
#      FRONTEND_URL / Hub ALLOWED_ORIGINS must include it.
#   4. MS must be reachable at E2E_MS_URL and use the rebuilt native addon
#      with the PSBRep runtime handshake when Part Studio geometry is used.
#
# Example (isolated N9C stack):
#   $env:E2E_HUB_URL          = 'http://127.0.0.1:15400'
#   $env:E2E_MS_URL           = 'http://127.0.0.1:15401'
#   $env:E2E_WA_URL           = 'http://127.0.0.1:15402'
#   $env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:11500'
#   powershell -NoProfile -File scripts/e2e-workspace-runtime.ps1
#
# Evidence: JSON + sanitized logs under -OutDir (default
# %TEMP%\n9c-workspace-runtime-<timestamp>). Tokens, repo/private/temp
# absolute paths are redacted. auth.setup's session file is restored to its
# pre-run bytes (if it existed) so no isolated-stack token is left behind.
#
# This runner does not commit, publish or change product code.
# ============================================================
[CmdletBinding()]
param(
    [ValidateSet('on', 'off', 'invalid')]
    [string[]]$Modes = @('on', 'off', 'invalid'),
    [string]$OutDir = '',
    [switch]$IncludeN3B,
    [string]$TestMatch = '',
    [int]$WebPort = 15300
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "n9c-workspace-runtime-$Stamp"
}
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Fail([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

# --- 0. fail closed on missing/live endpoints -------------------------------
foreach ($name in @('E2E_HUB_URL', 'E2E_MS_URL', 'E2E_AZURITE_ENDPOINT')) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        Fail "$name is required; point it at the isolated stack (never live defaults). See the header of this script."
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

# Default seed user for the isolated Hub if the caller did not override it.
# The isolated bench Hub seeds the admin account from the root .env; using the
# same values keeps the runner reproducible without printing secrets.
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
    Write-Host 'WARN: E2E_TEST_USER_* not set; auth.setup will use its defaults (test@example.com).' -ForegroundColor Yellow
}

# Keep auth.setup from resetting A/B seeds; E-01 resets only the B seed itself.
$env:E2E_SKIP_SEED_RESET = '1'
$env:WORKSPACE_RUNTIME_WEB_PORT = [string]$WebPort
$env:WORKSPACE_RUNTIME_MODE = ''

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
    # ANSI when the file has no BOM, which corrupts Playwright JSON/Chinese
    # test titles and can inject control characters into JSON strings.
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $text = [System.IO.File]::ReadAllText($Path, $utf8)
    if ($null -eq $text) { return }

    # JWT / bearer / token query values.
    $text = [regex]::Replace($text, 'eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}', '<redacted-jwt>')
    $text = [regex]::Replace($text, '(?i)(authorization\s*[:=]\s*bearer\s+)[^\s"''\\]+', '$1<redacted>')
    $text = [regex]::Replace($text, '(?i)((?:access[_-]?token|refresh[_-]?token|token|api[_-]?key)\s*[=:]\s*["'']?)[A-Za-z0-9._~+/=-]{12,}', '$1<redacted>')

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
    # Redact any workspace path under a Windows user profile, including
    # private backend/native checkouts, without hard-coding a private path.
    $text = [regex]::Replace($text, '(?i)D:[\\/]+Github[\\/]+[^\\/\s"'']+', '<workspace>')
    $text = [regex]::Replace($text, '(?i)C:\\Users\\[^\\\s"'']+', '<user>')
    [System.IO.File]::WriteAllText($Path, $text, $utf8)
}

# --- 3. run modes -----------------------------------------------------------
$results = @()
$failed = $false

foreach ($mode in $Modes) {
    if (-not (Wait-PortFree -Port $WebPort -TimeoutSeconds 30)) {
        Fail "port $WebPort is still occupied; refusing to start the '$mode' server"
    }

    $env:WORKSPACE_RUNTIME_MODE = $mode
    $env:WORKSPACE_RUNTIME_WEB_PORT = [string]$WebPort
    $env:WORKSPACE_RUNTIME_JSON_OUTPUT = Join-Path $OutDir "$mode.json"
    $env:WORKSPACE_RUNTIME_OUTPUT_DIR = Join-Path $OutDir "artifacts-$mode"
    if (-not [string]::IsNullOrWhiteSpace($TestMatch)) {
        # Explicit selector for one checked-in slice (e.g. the G3 native-gate
        # specs). The caller owns the regex; it is passed to Playwright as-is.
        $env:WORKSPACE_RUNTIME_TEST_MATCH = $TestMatch
    } elseif ($IncludeN3B -and $mode -eq 'on') {
        $env:WORKSPACE_RUNTIME_TEST_MATCH = '(?:workspace-runtime-typed|n3b-zero-write)\.spec\.ts$'
    } else {
        $env:WORKSPACE_RUNTIME_TEST_MATCH = 'workspace-runtime-typed\.spec\.ts$'
    }

    $rawLog = Join-Path $OutDir "$mode.raw.log"
    $log = Join-Path $OutDir "$mode.log"
    Write-Host "=== workspace-runtime e2e mode=$mode (web :$WebPort) ===" -ForegroundColor Cyan

    Push-Location $WebDir
    try {
        # cmd.exe redirection avoids Windows PowerShell 5.1 wrapping native
        # stderr lines in NativeCommandError (which would abort under
        # $ErrorActionPreference='Stop' on harmless WebServer warnings).
        $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.workspace-runtime.config.ts > "' +
            $rawLog + '" 2>&1'
        & cmd.exe /d /s /c $cmdLine
        $exit = $LASTEXITCODE
    } finally {
        Pop-Location
    }

    Protect-Evidence -Path $rawLog
    Move-Item -LiteralPath $rawLog -Destination $log -Force
    Protect-Evidence -Path $env:WORKSPACE_RUNTIME_JSON_OUTPUT

    $results += [pscustomobject]@{
        Mode = $mode
        ExitCode = $exit
        Json = $env:WORKSPACE_RUNTIME_JSON_OUTPUT
        Log = $log
    }
    if ($exit -ne 0) { $failed = $true }
}

# --- 4. cleanup / restore ---------------------------------------------------
foreach ($mode in $Modes) {
    $artifactDir = Join-Path $OutDir "artifacts-$mode"
    if (Test-Path -LiteralPath $artifactDir) {
        Remove-Item -LiteralPath $artifactDir -Recurse -Force
    }
}

if ($null -ne $sessionBackup) {
    [System.IO.File]::WriteAllBytes($SessionFile, $sessionBackup)
} elseif (Test-Path -LiteralPath $SessionFile) {
    Remove-Item -LiteralPath $SessionFile -Force
}

Write-Host ''
Write-Host '=== result summary ===' -ForegroundColor Cyan
$results | Format-Table -AutoSize | Out-String | Write-Host
Write-Host "evidence: $OutDir" -ForegroundColor Green

if ($failed) { exit 1 }
exit 0
