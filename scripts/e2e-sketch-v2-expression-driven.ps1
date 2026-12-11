# ============================================================
# e2e-sketch-v2-expression-driven.ps1 — checked-in runner for the v2 dimension
# expressions + driven dimensions + canvas-pick Web UI true-stack e2e
# (test-only, 2026-12-10).
#
# It starts ITS OWN Vite server on SKETCH_V2_EXPRESSION_WEB_PORT (default 15328)
# with explicit v2 gates via playwright.sketch-v2-expression-driven.config.ts.
# It never reuses the live :5300 dev server or another e2e server (Mirror 15325,
# Pattern 15326, Pattern manage 15327), and it never starts/stops Docker or the
# live stack; the isolated stack (Hub/MS/WA/Azurite on canary-only 299xx ports)
# is prepared by the operator/test harness first.
#
# PREREQUISITES
#   1. Isolated stack running; point E2E_HUB_URL / E2E_MS_URL / E2E_WA_URL /
#      E2E_AZURITE_ENDPOINT at it. Live defaults (5400/5401/5402/10500) are
#      refused.
#   2. Isolated MS env (test only; product defaults stay off):
#        RPC_SKETCH_V2_MODE=enforce
#        RPC_V2_FIELDS_MODE=enforce
#        SKETCH_V2_SOLVER_MODE=worker
#        SKETCH_V2_OUTPUT_MODE=enforce
#        SKETCH_V2_OUTPUT_RPC=on
#        SKETCH_V2_CREATE=on
#        SKETCH_V2_FEATURE_CONSUME=on
#        SKETCH_V2_DIMENSION_EXPRESSION=enforce   <-- Phase A (default off)
#        SKETCH_OUTPUT_RECORD_V105_ENABLED=true
#        NAMING_V2_ENABLED=true
#        SKETCH_V2_SHARED_VERTEX_REGIONS=enforce (rectangle loop Region)
#        SKETCH_V2_OUTPUT_UNDO_GROUP=on          <-- one undo removes design+output
#      Driven dimensions are web-only (`updateConstraintDimension.driving`); the
#      private server has no separate driven env. The MS must run the current
#      working-tree source (tsx) with the shared dist built from the same source.
#   3. E2E_TEST_USER_EMAIL/PASSWORD for the isolated Hub admin (or the root
#      .env IMODELHUB_ADMIN_* values).
#   4. Optional SKETCH_V2_STACK_STATE pointing at the isolated stack state JSON
#      (harness state/stack.json); when present its flags are enforced.
#
# Evidence: JSON + sanitized log + screenshots under -OutDir
# (default %TEMP%\sketch-v2-expression-driven-e2e-<stamp>). Tokens/absolute
# paths are redacted; the production auth session file is restored afterwards.
#
# This runner does not commit, publish or change product code.
# ============================================================
[CmdletBinding()]
param(
    [string]$OutDir = '',
    [int]$WebPort = 15328
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "sketch-v2-expression-driven-e2e-$Stamp"
}
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Fail([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

foreach ($name in @('E2E_HUB_URL', 'E2E_MS_URL', 'E2E_AZURITE_ENDPOINT', 'E2E_WA_URL')) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        Fail "$name is required; point it at the isolated stack (never live defaults)."
    }
}

$liveChecks = @(
    @{ Name = 'E2E_HUB_URL'; Port = 5400 },
    @{ Name = 'E2E_MS_URL'; Port = 5401 },
    @{ Name = 'E2E_WA_URL'; Port = 5402 },
    @{ Name = 'E2E_AZURITE_ENDPOINT'; Port = 10500 },
    @{ Name = 'E2E_AZURITE_ENDPOINT'; Port = 10501 },
    @{ Name = 'E2E_AZURITE_ENDPOINT'; Port = 10502 }
)
foreach ($check in $liveChecks) {
    $raw = [Environment]::GetEnvironmentVariable($check.Name)
    if ([string]::IsNullOrWhiteSpace($raw)) { continue }
    try { $uri = [Uri]$raw } catch { Fail "$($check.Name) is not a valid URL" }
    if (($uri.Host -eq '127.0.0.1' -or $uri.Host -eq 'localhost') -and $uri.Port -eq $check.Port) {
        Fail "$($check.Name) points at the live stack port $($check.Port); refusing to run."
    }
}

# Never share another e2e's own Vite port (15325 Mirror, 15326 Pattern,
# 15327 Pattern manage) or another spec's server.
if ($WebPort -eq 15325 -or $WebPort -eq 15326 -or $WebPort -eq 15327) {
    Fail 'ports 15325/15326/15327 belong to other e2e servers; use the expression default 15328.'
}

# The isolated MS must serve the v2 create/consume/read/expression surfaces this
# spec uses.
if (-not [string]::IsNullOrWhiteSpace($env:SKETCH_V2_STACK_STATE) -and
    (Test-Path -LiteralPath $env:SKETCH_V2_STACK_STATE)) {
    try {
        $stack = Get-Content -LiteralPath $env:SKETCH_V2_STACK_STATE -Raw | ConvertFrom-Json
        $required = [ordered]@{
            SKETCH_V2_CREATE = 'on'
            SKETCH_V2_FEATURE_CONSUME = 'on'
            SKETCH_V2_OUTPUT_RPC = 'on'
            SKETCH_V2_SHARED_VERTEX_REGIONS = 'enforce'
            SKETCH_V2_OUTPUT_UNDO_GROUP = 'on'
            SKETCH_V2_DIMENSION_EXPRESSION = 'enforce'
        }
        foreach ($key in $required.Keys) {
            $value = [string]$stack.flags.$key
            if ($value -ne $required[$key]) {
                Fail "isolated MS $key must be '$($required[$key])' (got '$value')."
            }
        }
    } catch {
        Fail "could not verify the isolated stack flags from SKETCH_V2_STACK_STATE: $($_.Exception.Message)"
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

# auth.setup only logs in; the spec resets its own fresh B-model documents.
$env:E2E_SKIP_SEED_RESET = '1'
$env:SKETCH_V2_E2E_MODE = 'enforce'
if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_EXPRESSION_PROJECT_NAME)) {
    $env:E2E_SKETCH_V2_EXPRESSION_PROJECT_NAME = "E2E Sketch V2 Expression UI $Stamp"
}
$env:SKETCH_V2_EXPRESSION_WEB_PORT = [string]$WebPort
$shotDir = Join-Path $OutDir 'shots'
$env:SKETCH_V2_EXPRESSION_SHOT_DIR = $shotDir
$env:SKETCH_V2_EXPRESSION_JSON_OUTPUT = Join-Path $OutDir 'sketch-v2-expression-driven-enforce.json'
$env:SKETCH_V2_EXPRESSION_OUTPUT_DIR = Join-Path $OutDir 'artifacts'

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

if (-not (Wait-PortFree -Port $WebPort -TimeoutSeconds 30)) {
    Fail "port $WebPort is still occupied; refusing to start the sketch v2 expression server"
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

$rawLog = Join-Path $OutDir 'sketch-v2-expression-driven.raw.log'
$log = Join-Path $OutDir 'sketch-v2-expression-driven.log'
Write-Host "=== v2 dimension expression/driven UI e2e (web :$WebPort) ===" -ForegroundColor Cyan

Push-Location $WebDir
try {
    $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.sketch-v2-expression-driven.config.ts > "' +
        $rawLog + '" 2>&1'
    & cmd.exe /d /s /c $cmdLine
    $exit = $LASTEXITCODE
} finally {
    Pop-Location
}

Protect-Evidence -Path $rawLog
Move-Item -LiteralPath $rawLog -Destination $log -Force
Protect-Evidence -Path $env:SKETCH_V2_EXPRESSION_JSON_OUTPUT

$artifactDir = $env:SKETCH_V2_EXPRESSION_OUTPUT_DIR
if (Test-Path -LiteralPath $artifactDir) {
    if ($exit -eq 0) {
        Remove-Item -LiteralPath $artifactDir -Recurse -Force
    } else {
        Get-ChildItem -LiteralPath $artifactDir -Recurse -File |
            Where-Object { $_.Extension -in @('.md', '.txt', '.log', '.json') } |
            ForEach-Object { Protect-Evidence -Path $_.FullName }
    }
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
$stackFlags = 'SKETCH_V2_STACK_STATE not provided'
if (-not [string]::IsNullOrWhiteSpace($env:SKETCH_V2_STACK_STATE) -and
    (Test-Path -LiteralPath $env:SKETCH_V2_STACK_STATE)) {
    try {
        $stack = Get-Content -LiteralPath $env:SKETCH_V2_STACK_STATE -Raw | ConvertFrom-Json
        $lines = @('isolated stack flags (no secrets)')
        foreach ($prop in $stack.flags.PSObject.Properties) { $lines += "$($prop.Name)=$($prop.Value)" }
        $flagPath = Join-Path $OutDir 'isolated-stack-flags.txt'
        Set-Content -LiteralPath $flagPath -Encoding utf8 -Value $lines
        Protect-Evidence -Path $flagPath
        $stackFlags = 'isolated-stack-flags.txt'
    } catch {
        $stackFlags = "unreadable: $($_.Exception.Message)"
    }
}
$envPath = Join-Path $OutDir 'runner-environment.txt'
Set-Content -LiteralPath $envPath -Encoding utf8 -Value @(
    "v2 dimension expression/driven UI e2e runner evidence ($Stamp)",
    "SKETCH_V2_E2E_MODE=enforce",
    "VITE_SKETCH_V2_MODE=enforce",
    "VITE_SKETCH_V2_EDITOR=enforce",
    "VITE_SKETCH_V2_OUTPUT_UI=enforce",
    "VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=enforce (Phase A; product default off)",
    "VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce (Phase B; product default off)",
    "VITE_SKETCH_V2_CANVAS_PICK=enforce (R-SKETCH-19; product default off)",
    "VITE_RPC_V2_WRITE_MODE=<unset: legacy insertFeature row carrying additive v2 regionRefs>",
    "VITE_E2E_HOOKS=true",
    "VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000 (test build only)",
    "E2E_SKETCH_V2_EXPRESSION_PROJECT_NAME=$($env:E2E_SKETCH_V2_EXPRESSION_PROJECT_NAME)",
    "SKETCH_V2_EXPRESSION_WEB_PORT=$WebPort",
    "E2E_MS_URL=$($env:E2E_MS_URL)",
    "ms-health=$msHealth",
    "docker-containers-unchanged=$dockerUnchanged",
    "stack-flags=$stackFlags"
)
Protect-Evidence -Path $envPath

if ($null -ne $sessionBackup) {
    [System.IO.File]::WriteAllBytes($SessionFile, $sessionBackup)
} elseif (Test-Path -LiteralPath $SessionFile) {
    Remove-Item -LiteralPath $SessionFile -Force
}

Write-Host "evidence: $OutDir"
if ($exit -eq 0) { Write-Host "exit=0" -ForegroundColor Green } else { Write-Host "exit=$exit" -ForegroundColor Red }
exit $exit
