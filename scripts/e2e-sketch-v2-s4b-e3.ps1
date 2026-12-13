# ============================================================
# e2e-sketch-v2-s4b-e3.ps1 — checked-in runner for the S4b
# PRODUCT-path E3 true-stack spec (test-only, 2026-12-13).
#
# It starts ITS OWN Vite server on SKETCH_V2_S4B_E3_WEB_PORT
# (default 15319) through luban-cad/apps/web/playwright.sketch-v2-s4b-e3.config.ts.
# It never reuses the live :5300 dev server, the S4b planner server on 15316,
# the S5 seed server on 15317, the S4b product E2 server on 15318 or another
# spec's server, and it never starts/stops Docker or the live stack.
#
# The spec exercises the REAL v2 sketch UI, REAL Transform/Midline Ribbon
# entries, the REAL strict getSketchV2Output -> FeatureDialog consume path and
# a REAL UI extrude with OUTPUT GENERATION ON, then product undo/redo, a
# no-selection negative cell, an explicit push and a cold reopen on a new
# page/WS session. This runner does NOT enable tools, change capability state,
# edit product source or touch the shared/backend repositories.
#
# PREREQUISITES
#   1. The stack is already running (release Hub/WA/Azurite through isolated
#      proxies; paired source-mode/candidate modeling-server via E2E_MS_URL).
#      Point the E2E_* variables at it. The script refuses the live defaults
#      (Hub :5400, MS :5401, WA :5402, Azurite :10500/10501/10502) so a
#      forgotten variable cannot silently target the live stack.
#   2. The modeling-server host process must already be running on E2E_MS_URL
#      with the OUTPUT-ON E3 gate profile:
#        RPC_SKETCH_V2_MODE=enforce
#        RPC_V2_FIELDS_MODE=enforce
#        SKETCH_V2_CREATE=on
#        SKETCH_V2_DELETE=on
#        SKETCH_V2_SOLVER_MODE=worker
#        SKETCH_V2_SHARED_VERTEX_REGIONS=enforce
#        NAMING_V2_ENABLED=true
#        SKETCH_OUTPUT_RECORD_V105_ENABLED=true
#        SKETCH_V2_OUTPUT_MODE=enforce
#        SKETCH_V2_OUTPUT_RPC=on
#        SKETCH_V2_FEATURE_CONSUME=on
#        SKETCH_V2_OUTPUT_UNDO_GROUP=on
#        LUBAN_SOLVER_PROFILE=local-lan
#        LUBAN_SOLVER_MODE=worker
#        LUBAN_SLVS_NODE=<candidate>\native\slvs\build\Release\slvs.node
#        LUBAN_COMMAND_JOURNAL_HIGH_WATER_DIR=<fresh high-water dir>
#        NODE_ENV=production
#      Default candidate artifact tree (repo-relative, never started here):
#        <repo>\dist-backend\modeling-server-s4f-candidate
#      Start it manually with: node dist/main.js (host :5401 / proxy upstream).
#      A paired source-mode MS is allowed with -SkipCandidateCheck; the
#      source/contract check below still applies.
#   3. SKETCH_V2_STACK_STATE is REQUIRED: a readable JSON file carrying the
#      real stack state (no secrets). Schema:
#        {
#          "startedAt": "<ISO timestamp>",
#          "highWaterDir": "<absolute fresh LUBAN_COMMAND_JOURNAL_HIGH_WATER_DIR>",
#          "flags": {
#            "RPC_SKETCH_V2_MODE": "enforce",
#            "RPC_V2_FIELDS_MODE": "enforce",
#            "SKETCH_V2_CREATE": "on",
#            "SKETCH_V2_DELETE": "on",
#            "SKETCH_V2_SOLVER_MODE": "worker",
#            "SKETCH_V2_SHARED_VERTEX_REGIONS": "enforce",
#            "NAMING_V2_ENABLED": "true",
#            "SKETCH_OUTPUT_RECORD_V105_ENABLED": "true",
#            "SKETCH_V2_OUTPUT_MODE": "enforce",
#            "SKETCH_V2_OUTPUT_RPC": "on",
#            "SKETCH_V2_FEATURE_CONSUME": "on",
#            "SKETCH_V2_OUTPUT_UNDO_GROUP": "on",
#            "LUBAN_SOLVER_PROFILE": "local-lan",
#            "LUBAN_SOLVER_MODE": "worker"
#          }
#        }
#      The runner fails closed if the file is missing/unreadable, any required
#      flag is missing or not the exact expected value, the high-water dir is
#      missing/not a directory, or it contains any entry at all.
#   4. Source/contract PAIRING check: the shared source
#      LubanFeatureRpcInterface.interfaceVersion (must be >= 1.93.0 for the
#      additive outputState receipt) must EXACTLY match the running MS
#      /rpc/metadata contract version. A 1.92/output-off MS is rejected.
#   5. A real LubanCAD 1.0.5 greenfield v2-sketch fixture (.bim), its Part
#      Studio scope id and (recommended) its manifest in:
#        E2E_SKETCH_V2_FIXTURE
#        E2E_SKETCH_V2_SCOPE_ID
#        E2E_SKETCH_V2_MANIFEST
#   6. E2E_TEST_USER_EMAIL/PASSWORD for the Hub admin (or IMODELHUB_ADMIN_* in
#      the root .env). IMODELHUB_API_KEY (or AGENT_API_KEY) must match the WA
#      internal key so resetFixtureImodel can convert the .bim baseline.
#   7. Run serial only: no concurrent Playwright/runner may share this stack.
#      If the Hub returns 429 or the auth session rotates, stop and report.
#
# Example (candidate/source stack profile; upstream live stack must be running):
#   $env:E2E_HUB_URL          = 'http://127.0.0.1:29100'
#   $env:E2E_MS_URL           = 'http://127.0.0.1:29101'
#   $env:E2E_WA_URL           = 'http://127.0.0.1:29102'
#   $env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:29105'
#   $env:E2E_SKETCH_V2_FIXTURE  = '<temp>\s4f-fixture-20261212-204118\c13-conic-1.0.5.bim'
#   $env:E2E_SKETCH_V2_SCOPE_ID = 'c13-conic-e2e-scope-20261209'
#   $env:E2E_SKETCH_V2_MANIFEST = '<temp>\s4f-fixture-20261212-204118\c13-conic-1.0.5.manifest.json'
#   $env:SKETCH_V2_STACK_STATE  = '<temp>\s4b-e3-stack-state.json'
#   powershell -NoProfile -File scripts/e2e-sketch-v2-s4b-e3.ps1
#   # source-mode MS instead of a candidate artifact tree:
#   powershell -NoProfile -File scripts/e2e-sketch-v2-s4b-e3.ps1 -SkipCandidateCheck
#
# Evidence: JSON + sanitized log + explicit run manifest under -OutDir
# (default %TEMP%\sketch-v2-s4b-e3-<timestamp>). Tokens and absolute paths are
# redacted. auth.setup's session file is restored to its pre-run bytes in a
# finally block around the Playwright/evidence pipeline.
#
# This runner does not commit, publish, change product code, enable tools or
# claim live/1:1, release or QA status.
# ============================================================
[CmdletBinding()]
param(
    [string]$OutDir = '',
    [int]$WebPort = 15319,
    [string]$CandidateDir = '',
    [switch]$SkipCandidateCheck
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
$SharedIfaceFile = Join-Path $RepoRoot 'luban-cad\packages\shared\src\rpc\LubanFeatureRpcInterface.ts'
if ([string]::IsNullOrWhiteSpace($CandidateDir)) {
    $CandidateDir = Join-Path $RepoRoot 'dist-backend\modeling-server-s4f-candidate'
}
$CandidateDir = [System.IO.Path]::GetFullPath($CandidateDir)
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "sketch-v2-s4b-e3-$Stamp"
}
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Fail([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

# --- 0a. web port must not be live / a known e2e port ----------------------
if ($WebPort -le 0) { Fail "WebPort must be a positive integer (got $WebPort)." }
$reservedWebPorts = @(5300, 5301, 5400, 5401, 5402, 5403, 10500, 10501, 10502,
    15300, 15310, 15312, 15313, 15314, 15315, 15316, 15317, 15318, 15320, 15321)
$reservedWebPorts += 15325..15334
if ($reservedWebPorts -contains $WebPort) {
    Fail "WebPort $WebPort is a live/known e2e port; choose an unused port (default 15319)."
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
        Fail "$($check.Name) points at a live stack direct port ($($check.Ports -join '/')) on $($uri.Host); refusing to run. Use the isolated proxy/ports."
    }
}

# --- 0c. required verified stack state (14 output-on gates + fresh high-water)
if ([string]::IsNullOrWhiteSpace($env:SKETCH_V2_STACK_STATE)) {
    Fail 'SKETCH_V2_STACK_STATE is required: a readable stack-state JSON with the exact 14 output-on flags and a fresh highWaterDir. See the header schema.'
}
if (-not (Test-Path -LiteralPath $env:SKETCH_V2_STACK_STATE -PathType Leaf)) {
    Fail "SKETCH_V2_STACK_STATE does not exist or is not a file: $($env:SKETCH_V2_STACK_STATE)"
}
try {
    $stackState = Get-Content -LiteralPath $env:SKETCH_V2_STACK_STATE -Raw | ConvertFrom-Json
} catch {
    Fail "SKETCH_V2_STACK_STATE is not readable JSON: $($_.Exception.Message)"
}
if ($null -eq $stackState.flags) {
    Fail 'SKETCH_V2_STACK_STATE must contain a flags object.'
}
$flagValues = @{}
foreach ($prop in $stackState.flags.PSObject.Properties) {
    $flagValues[$prop.Name] = ([string]$prop.Value).Trim()
}
$expectedStackFlags = [ordered]@{
    RPC_SKETCH_V2_MODE              = 'enforce'
    RPC_V2_FIELDS_MODE              = 'enforce'
    SKETCH_V2_CREATE                = 'on'
    SKETCH_V2_DELETE                = 'on'
    SKETCH_V2_SOLVER_MODE           = 'worker'
    SKETCH_V2_SHARED_VERTEX_REGIONS = 'enforce'
    NAMING_V2_ENABLED               = 'true'
    SKETCH_OUTPUT_RECORD_V105_ENABLED = 'true'
    SKETCH_V2_OUTPUT_MODE           = 'enforce'
    SKETCH_V2_OUTPUT_RPC            = 'on'
    SKETCH_V2_FEATURE_CONSUME       = 'on'
    SKETCH_V2_OUTPUT_UNDO_GROUP     = 'on'
    LUBAN_SOLVER_PROFILE            = 'local-lan'
    LUBAN_SOLVER_MODE               = 'worker'
}
foreach ($name in $expectedStackFlags.Keys) {
    if (-not $flagValues.ContainsKey($name)) {
        Fail "SKETCH_V2_STACK_STATE.flags is missing required flag $name."
    }
    $expected = [string]$expectedStackFlags[$name]
    $actual = [string]$flagValues[$name]
    if ($actual -ne $expected) {
        Fail "SKETCH_V2_STACK_STATE.flags.$name must be '$expected' but is '$actual'."
    }
}
$highWaterDir = ([string]$stackState.highWaterDir).Trim()
if ([string]::IsNullOrWhiteSpace($highWaterDir)) {
    Fail 'SKETCH_V2_STACK_STATE.highWaterDir is required (absolute fresh LUBAN_COMMAND_JOURNAL_HIGH_WATER_DIR).'
}
try { $highWaterDir = [System.IO.Path]::GetFullPath($highWaterDir) } catch {
    Fail "SKETCH_V2_STACK_STATE.highWaterDir is not a valid path: $($_.Exception.Message)"
}
if (-not (Test-Path -LiteralPath $highWaterDir -PathType Container)) {
    Fail "highWaterDir does not exist or is not a directory: $highWaterDir"
}
$highWaterEntries = @(Get-ChildItem -LiteralPath $highWaterDir -Recurse -Force -ErrorAction SilentlyContinue)
if ($highWaterEntries.Count -gt 0) {
    Fail "highWaterDir is not fresh: it contains $($highWaterEntries.Count) entr(y/ies); it must be empty. Restart the MS with a new empty high-water directory."
}
$stackStartedAt = ([string]$stackState.startedAt).Trim()

# --- 0d. candidate artifact tree (never started by this runner) -------------
$candidateMain = Join-Path $CandidateDir 'dist\main.js'
$candidateSlvs = Join-Path $CandidateDir 'native\slvs\build\Release\slvs.node'
if (-not $SkipCandidateCheck) {
    if (-not (Test-Path -LiteralPath $candidateMain)) {
        Fail "candidate modeling-server dist\main.js not found at $candidateMain (pass -CandidateDir, or -SkipCandidateCheck for a paired source-mode MS)."
    }
    if (-not (Test-Path -LiteralPath $candidateSlvs)) {
        Fail "candidate solver addon not found at $candidateSlvs (pass -CandidateDir, or -SkipCandidateCheck for a paired source-mode MS)."
    }
}

# --- 0e. source/contract pairing check (shared source == running MS) --------
if (-not (Test-Path -LiteralPath $SharedIfaceFile -PathType Leaf)) {
    Fail "shared LubanFeatureRpcInterface source not found: $SharedIfaceFile"
}
$sharedInterfaceVersion = 'unavailable'
$ifaceMatch = Select-String -LiteralPath $SharedIfaceFile -Pattern 'interfaceVersion\s*=\s*"([^"]+)"' |
    Select-Object -First 1
if ($null -ne $ifaceMatch) {
    $sharedInterfaceVersion = $ifaceMatch.Matches[0].Groups[1].Value
}
if ($sharedInterfaceVersion -eq 'unavailable') {
    Fail "could not parse shared LubanFeatureRpcInterface.interfaceVersion from $SharedIfaceFile"
}
$sharedVersionParsed = $null
try { $sharedVersionParsed = [version]$sharedInterfaceVersion } catch { }
if ($null -eq $sharedVersionParsed -or
    ($sharedVersionParsed.Major -eq 1 -and $sharedVersionParsed.Minor -lt 93)) {
    Fail "shared LubanFeatureRpcInterface.interfaceVersion=$sharedInterfaceVersion is below 1.93.0; the E3 outputState/consume profile requires a paired 1.93+ MS."
}
$msMetadataUrl = "$($env:E2E_MS_URL)/rpc/metadata"
$msInterfaceVersion = 'unavailable'
try {
    $metadata = Invoke-WebRequest -Uri $msMetadataUrl -TimeoutSec 15 -UseBasicParsing
    $metadataText = [string]$metadata.Content
    $msMatch = [regex]::Match($metadataText, 'LubanFeatureRpcInterface-(\d+\.\d+\.\d+)-')
    if ($msMatch.Success) { $msInterfaceVersion = $msMatch.Groups[1].Value }
} catch {
    Fail "MS /rpc/metadata is not reachable at $msMetadataUrl : $($_.Exception.Message)"
}
if ($msInterfaceVersion -eq 'unavailable') {
    Fail "MS /rpc/metadata did not expose LubanFeatureRpcInterface-<version>; the E3 source/contract pairing cannot be verified."
}
if ($msInterfaceVersion -ne $sharedInterfaceVersion) {
    Fail "source/contract mismatch: shared LubanFeatureRpcInterface=$sharedInterfaceVersion but MS /rpc/metadata=$msInterfaceVersion. Use a paired MS."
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

function Set-ExpectedEnv([string]$Name, [object]$Value) {
    if ($null -eq $Value) { return }
    $text = [string]$Value
    if ([string]::IsNullOrWhiteSpace($text)) { return }
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($Name))) {
        Set-Item -Path "Env:$Name" -Value $text
    }
}

# Fixture manifest cross-checks (optional but recommended; fail closed on drift).
if (-not [string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_MANIFEST)) {
    if (-not (Test-Path -LiteralPath $env:E2E_SKETCH_V2_MANIFEST)) {
        Fail "E2E_SKETCH_V2_MANIFEST does not exist: $($env:E2E_SKETCH_V2_MANIFEST)"
    }
    $manifest = Get-Content -LiteralPath $env:E2E_SKETCH_V2_MANIFEST -Raw | ConvertFrom-Json
    if (-not [string]::IsNullOrWhiteSpace([string]$manifest.scopeId) -and
        [string]$manifest.scopeId -ne $env:E2E_SKETCH_V2_SCOPE_ID) {
        Fail "manifest scopeId ($($manifest.scopeId)) does not match E2E_SKETCH_V2_SCOPE_ID ($env:E2E_SKETCH_V2_SCOPE_ID)."
    }
    if (-not [string]::IsNullOrWhiteSpace([string]$manifest.fixtureSha256)) {
        $actualSha = (Get-FileHash -LiteralPath $fixturePath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actualSha -ne ([string]$manifest.fixtureSha256).ToLowerInvariant()) {
            Fail "fixture SHA256 ($actualSha) does not match manifest ($($manifest.fixtureSha256)); refusing to run."
        }
    }
    Set-ExpectedEnv 'E2E_SKETCH_V2_SKETCH_ELEMENT_ID' $manifest.sketchElementId
    Set-ExpectedEnv 'E2E_SKETCH_V2_SKETCH_ID' $manifest.sketchId
    Set-ExpectedEnv 'E2E_SKETCH_V2_DESIGN_HASH' $manifest.designHash
    Set-ExpectedEnv 'E2E_SKETCH_V2_JOURNAL_SEQ' $manifest.journalSeq
    if ($manifest.rawLegacyParams -is [string]) {
        Set-ExpectedEnv 'E2E_SKETCH_V2_LEGACY_PARAMS' $manifest.rawLegacyParams
    }
}

# auth.setup only logs in; the spec resets the fixture iModel itself.
$env:E2E_SKIP_SEED_RESET = '1'
$env:SKETCH_V2_E2E_MODE = 'enforce'
$env:SKETCH_V2_S4B_E3_OUTPUT_MODE = 'on'
if ([string]::IsNullOrWhiteSpace($env:E2E_SKETCH_V2_S4B_E3_PROJECT_NAME)) {
    # NEW project per runner invocation; resetFixtureImodel writes the B-model
    # marker and deletes only this project's fixture iModel.
    $env:E2E_SKETCH_V2_S4B_E3_PROJECT_NAME = "E2E Sketch V2 S4b E3 $Stamp"
}
$env:SKETCH_V2_S4B_E3_WEB_PORT = [string]$WebPort
$env:SKETCH_V2_S4B_E3_JSON_OUTPUT = Join-Path $OutDir 's4b-e3-enforce.json'
$env:SKETCH_V2_S4B_E3_OUTPUT_DIR = Join-Path $OutDir 'artifacts-s4b-e3'
$env:SKETCH_V2_S4B_E3_MANIFEST = Join-Path $OutDir 's4b-e3-run-manifest.json'

# --- 0f. MS health preflight ------------------------------------------------
$msHealthBefore = 'unavailable'
try {
    $msHealthBefore = (Invoke-RestMethod -Uri "$($env:E2E_MS_URL)/health" -TimeoutSec 10 -ErrorAction Stop) |
        ConvertTo-Json -Compress -Depth 6
} catch {
    Fail "modeling-server is not reachable at E2E_MS_URL=$($env:E2E_MS_URL)/health: $($_.Exception.Message)"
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

    # Replace the narrower machine paths BEFORE their parent roots, otherwise a
    # parent replacement would hide the CandidateDir/fixture/high-water values.
    $replacements = [ordered]@{
        ($CandidateDir) = '<candidate>'
        ($CandidateDir.Replace('\', '/')) = '<candidate>'
        ($CandidateDir.Replace('\', '\\')) = '<candidate>'
        ($highWaterDir) = '<high-water>'
        ($highWaterDir.Replace('\', '/')) = '<high-water>'
        ($highWaterDir.Replace('\', '\\')) = '<high-water>'
        ($fixturePath) = '<fixture>'
        ($fixturePath.Replace('\', '/')) = '<fixture>'
        ($fixturePath.Replace('\', '\\')) = '<fixture>'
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
$rawLog = Join-Path $OutDir 's4b-e3-enforce.raw.log'
$log = Join-Path $OutDir 's4b-e3-enforce.log'
$envPath = Join-Path $OutDir 'runner-environment.txt'
$teardownPath = Join-Path $OutDir 'teardown.txt'
$contractPath = Join-Path $OutDir 'source-contract.txt'
$dockerBefore = @()
$dockerAfter = @()
$dockerUnchanged = $false

try {
    if (-not (Wait-PortFree -Port $WebPort -TimeoutSeconds 30)) {
        throw "port $WebPort is still occupied; refusing to start the s4b E3 server"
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

    Write-Host "=== sketch-v2 s4b E3 e2e (web :$WebPort, output ON) ===" -ForegroundColor Cyan

    Push-Location $WebDir
    try {
        $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.sketch-v2-s4b-e3.config.ts > "' +
            $rawLog + '" 2>&1'
        & cmd.exe /d /s /c $cmdLine
        $exit = $LASTEXITCODE
    } finally {
        Pop-Location
    }
    $runExit = $exit

    Protect-Evidence -Path $rawLog
    Move-Item -LiteralPath $rawLog -Destination $log -Force
    Protect-Evidence -Path $env:SKETCH_V2_S4B_E3_JSON_OUTPUT
    Protect-Evidence -Path $env:SKETCH_V2_S4B_E3_MANIFEST

    $webPortReleased = Wait-PortFree -Port $WebPort -TimeoutSeconds 30
    if (-not $webPortReleased) {
        Write-Host "port $WebPort is still occupied after the Playwright run" -ForegroundColor Red
        $runExit = 1
    }

    # --- 3. cleanup / evidence ------------------------------------------------
    $artifactDir = $env:SKETCH_V2_S4B_E3_OUTPUT_DIR
    if (Test-Path -LiteralPath $artifactDir) {
        if ($runExit -eq 0) {
            # The explicit run manifest lives in $OutDir, not in the disposable
            # Playwright artifacts directory, so PASS WITH NOT RUN stays auditable.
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
            ConvertTo-Json -Compress -Depth 6
    } catch {
        $msHealthAfter = "unavailable: $($_.Exception.Message)"
    }

    $flagLines = foreach ($name in $expectedStackFlags.Keys) {
        "$name=$($expectedStackFlags[$name])"
    }
    Set-Content -LiteralPath $envPath -Encoding utf8 -Value @(
        "sketch-v2 s4b E3 runner evidence ($Stamp)",
        "SKETCH_V2_E2E_MODE=enforce",
        "SKETCH_V2_S4B_E3_OUTPUT_MODE=on (spec asserts produced/eligible output records)",
        "stack-state=$($env:SKETCH_V2_STACK_STATE)",
        "stack-started-at=$stackStartedAt",
        "high-water-dir=$highWaterDir",
        "high-water-fresh-before-run=true",
        "stack-gates-verified=$($flagLines -join ';')",
        "shared-LubanFeatureRpcInterface-interfaceVersion=$sharedInterfaceVersion",
        "ms-rpc-metadata-interfaceVersion=$msInterfaceVersion",
        "source-contract-paired=true",
        "candidate-dir=$CandidateDir",
        "candidate-check-skipped=$([bool]$SkipCandidateCheck)",
        "candidate-main-present=$(Test-Path -LiteralPath $candidateMain)",
        "candidate-slvs-present=$(Test-Path -LiteralPath $candidateSlvs)",
        "E2E_SKETCH_V2_S4B_E3_PROJECT_NAME=$($env:E2E_SKETCH_V2_S4B_E3_PROJECT_NAME)",
        "E2E_SKETCH_V2_SCOPE_ID=$($env:E2E_SKETCH_V2_SCOPE_ID)",
        "SKETCH_V2_S4B_E3_WEB_PORT=$WebPort",
        "SKETCH_V2_S4B_E3_MANIFEST=$($env:SKETCH_V2_S4B_E3_MANIFEST)",
        "web-port-released-after-run=$webPortReleased",
        "E2E_HUB_URL=$($env:E2E_HUB_URL)",
        "E2E_MS_URL=$($env:E2E_MS_URL)",
        "E2E_WA_URL=$($env:E2E_WA_URL)",
        "E2E_AZURITE_ENDPOINT=$($env:E2E_AZURITE_ENDPOINT)",
        "ms-health-before=$msHealthBefore",
        "ms-health-after=$msHealthAfter",
        "docker-containers-unchanged=$dockerUnchanged",
        "docker-containers-before=$($dockerBefore.Count)",
        "docker-containers-after=$($dockerAfter.Count)",
        "docker-containers=$($dockerAfter -join ';')"
    )
    Set-Content -LiteralPath $contractPath -Encoding utf8 -Value @(
        "Source/contract pairing (no secrets):",
        "  shared-source: luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts",
        "  shared-interfaceVersion=$sharedInterfaceVersion",
        "  ms-metadata=$msMetadataUrl",
        "  ms-interfaceVersion=$msInterfaceVersion",
        "  paired=true",
        "  minimum-required=1.93.0 (additive outputState + output-on consume profile)"
    )
    Set-Content -LiteralPath $teardownPath -Encoding utf8 -Value @(
        "Runner cleanup (automated):",
        "  - Playwright webServer Vite process stopped (no reuseExistingServer)",
        "  - Playwright auth session file restored to its pre-run bytes (finally)",
        "  - run-local Playwright artifacts directory removed on success (kept on failure)",
        "  - explicit run manifest kept under the evidence directory (including PASS WITH NOT RUN)",
        "  - web port $WebPort released: $webPortReleased",
        "  - Docker container names/images unchanged: $dockerUnchanged",
        "",
        "External stack teardown (operator step; the runner never starts/stops Docker or the MS):",
        "  - stop the modeling-server host process and its SolverWorkerMain child",
        "  - stop the local TCP proxy used for the E2E_* URLs (if any)",
        "  - verify the live stack containers captured above are still running",
        "  - project: $($env:E2E_SKETCH_V2_S4B_E3_PROJECT_NAME)"
    )
    Protect-Evidence -Path $envPath
    Protect-Evidence -Path $contractPath
    Protect-Evidence -Path $teardownPath

    # Copy the verified stack flags (required state file; no secrets).
    $flagPath = Join-Path $OutDir 'stack-flags.txt'
    $flagFileLines = @("stack flags (from SKETCH_V2_STACK_STATE; no secrets)")
    foreach ($name in $expectedStackFlags.Keys) {
        $flagFileLines += "$name=$($flagValues[$name])"
    }
    $flagFileLines += "highWaterDir=$highWaterDir"
    $flagFileLines += "startedAt=$stackStartedAt"
    Set-Content -LiteralPath $flagPath -Encoding utf8 -Value $flagFileLines
    Protect-Evidence -Path $flagPath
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
