# ============================================================
# e2e-rpc-v2-write.ps1 — checked-in runner for the RPC v2 params-write
# true-stack e2e (AG1-RPC-V2-WRITE-E2E-2026-12-07).
#
# It starts ITS OWN Vite server on RPC_V2_WRITE_WEB_PORT (default 15310) with
# explicit VITE_* flags via luban-cad/apps/web/playwright.rpc-v2-write.config.ts.
# It never reuses the live :5300 dev server or a server built for another mode,
# and it never starts/stops Docker or the live stack.
#
# PREREQUISITES
#   1. An isolated stack is already running (Hub/MS/Azurite, isolated ports and
#      volumes). Point the E2E_* variables at it. The script refuses the live
#      defaults (Hub :5400, MS :5401, WA :5402, Azurite :10500) so a forgotten
#      variable cannot leak the run into the live stack.
#   2. The isolated web origin MUST be http://127.0.0.1:<port>; Hub
#      ALLOWED_ORIGINS and MS FRONTEND_URL/ALLOWED_ORIGINS must include it.
#   3. The isolated modeling-server must run with:
#        NAMING_V2_ENABLED=true
#        RPC_V2_WRITE_MODE=enforce|shadow   (matching -Mode)
#        RPC_V2_FIELDS_MODE=enforce         (read projection oracle)
#      and the document schema created at 1.0.4 (fresh seed).
#
# Example (isolated stack):
#   $env:E2E_HUB_URL          = 'http://127.0.0.1:15400'
#   $env:E2E_MS_URL           = 'http://127.0.0.1:15401'
#   $env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:11500'
#   powershell -NoProfile -File scripts/e2e-rpc-v2-write.ps1 -Mode enforce
#   powershell -NoProfile -File scripts/e2e-rpc-v2-write.ps1 -Mode shadow
#
# Evidence: JSON + sanitized log under -OutDir
# (default %TEMP%\rpc-v2-write-<mode>-<timestamp>). Tokens and absolute paths
# are redacted. auth.setup's session file is restored to its pre-run bytes (if
# it existed) so no isolated-stack token is left behind.
#
# This runner does not commit, publish or change product code.
# ============================================================
[CmdletBinding()]
param(
    [ValidateSet('enforce', 'shadow')]
    [string]$Mode = 'enforce',
    [string]$OutDir = '',
    [int]$WebPort = 15310
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "rpc-v2-write-$Mode-$Stamp"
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

# auth.setup only logs in; this spec resets the B seed itself in its test body.
$env:E2E_SKIP_SEED_RESET = '1'
$env:RPC_V2_E2E_MODE = $Mode
$env:RPC_V2_WRITE_WEB_PORT = [string]$WebPort
$env:RPC_V2_WRITE_JSON_OUTPUT = Join-Path $OutDir "$Mode.json"
$env:RPC_V2_WRITE_OUTPUT_DIR = Join-Path $OutDir "artifacts-$Mode"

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
    Fail "port $WebPort is still occupied; refusing to start the '$Mode' server"
}

$rawLog = Join-Path $OutDir "$Mode.raw.log"
$log = Join-Path $OutDir "$Mode.log"
Write-Host "=== rpc-v2-write e2e mode=$Mode (web :$WebPort) ===" -ForegroundColor Cyan

Push-Location $WebDir
try {
    # cmd.exe redirection avoids Windows PowerShell 5.1 wrapping native
    # stderr lines in NativeCommandError (which would abort under
    # $ErrorActionPreference='Stop' on harmless WebServer warnings).
    $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.rpc-v2-write.config.ts > "' +
        $rawLog + '" 2>&1'
    & cmd.exe /d /s /c $cmdLine
    $exit = $LASTEXITCODE
} finally {
    Pop-Location
}

Protect-Evidence -Path $rawLog
Move-Item -LiteralPath $rawLog -Destination $log -Force
Protect-Evidence -Path $env:RPC_V2_WRITE_JSON_OUTPUT

# --- 4. cleanup / restore ---------------------------------------------------
$artifactDir = Join-Path $OutDir "artifacts-$Mode"
if (Test-Path -LiteralPath $artifactDir) {
    Remove-Item -LiteralPath $artifactDir -Recurse -Force
}

if ($null -ne $sessionBackup) {
    [System.IO.File]::WriteAllBytes($SessionFile, $sessionBackup)
} elseif (Test-Path -LiteralPath $SessionFile) {
    Remove-Item -LiteralPath $SessionFile -Force
}

Write-Host ''
Write-Host "exit=$exit mode=$Mode evidence=$OutDir" -ForegroundColor $(if ($exit -eq 0) { 'Green' } else { 'Red' })
if ($exit -ne 0) { exit 1 }
exit 0
