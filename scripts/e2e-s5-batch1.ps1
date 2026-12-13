# ============================================================
# e2e-s5-batch1.ps1 — checked-in runner for the S5 Batch 1 V1→v2 seed
# migration (test-only, 2026-12-13).
#
# Specs (one unique project + run-suffixed iModels per invocation):
#   e2e/draft-ui.spec.ts
#   e2e/move-face-ui.spec.ts
#   e2e/mirror-face-ui.spec.ts
#   e2e/part-rename.spec.ts
#   e2e/chamfer-expression.spec.ts
#
# It starts ITS OWN Vite server on E2E_S5_BATCH1_WEB_PORT (default 15322)
# through luban-cad/apps/web/playwright.s5-batch1.config.ts. It never reuses
# the live :5300 dev server or another spec's server, and it never
# starts/stops Docker, the modeling-server or the TCP proxy. The test build
# pins VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS=600000 so a mid-test autosave push
# cannot clear the native undo/redo stack the undo/reload specs assert.
#
# The migrated specs seed their box sketches through createSketchV2 +
# applySketchEdit and consume the stored output's full-pin RegionRefV2 in a
# normal FeatureOp; they assert ZERO insertSketch/updateSketch/
# updateSketchConstraint frames. Product UI paths (face pick, draft/moveFace/
# mirror/chamfer dialogs, rename, variables) and all original product
# assertions are kept.
#
# PREREQUISITES
#   1. Hub/WA/Azurite are the ALREADY-RUNNING RELEASE stack, reached through
#      the checked-in TCP proxy (29100 Hub / 29101 MS / 29102 WA / 29105
#      Azurite). modeling-server is the CANDIDATE host process behind that
#      proxy. Only the Playwright Vite web server (:15322) is isolated; this
#      runner does NOT provide an isolated stack or a fresh database. Point the
#      E2E_* variables at the proxy and the script refuses the live direct
#      defaults (Hub :5400, MS :5401, WA :5402, Azurite :10500/10501/10502).
#   2. The candidate modeling-server host process must already be running on
#      E2E_MS_URL with the output-on v2 gate profile documented below. The
#      runner machine-checks it through a required stack-state JSON:
#        $env:SKETCH_V2_STACK_STATE = '<temp>\s5-batch1-stack-state.json'
#      Schema: { "flags": { <14 exact flags> }, "highWaterDir": "<fresh dir>",
#                optional "startedAt": "..." }
#      Required flags (14; same output-on profile as the S4b E3 runner):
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
#      The runner fails closed if the file is missing/unreadable, any required
#      flag is missing or not the exact expected value, the high-water dir is
#      missing/not a directory, or it contains any entry at all.
#   3. Source/contract PAIRING + candidate metadata: the shared source
#      LubanFeatureRpcInterface.interfaceVersion must be exactly 1.94.0 and the
#      running MS /rpc/metadata must expose
#      LubanFeatureRpcInterface-1.94.0-.... A 1.93 or unpaired MS is rejected.
#   4. Candidate artifact tree (never started here). Default:
#        <repo>\dist-backend\modeling-server-s4c-entityclass-194-candidate
#      (extract modeling-server-win-x64-s4c-entityclass-194-candidate.tgz
#      there, or pass -CandidateDir; -SkipCandidateCheck is for a paired
#      source-mode MS). Must contain dist/main.js and
#      native/slvs/build/Release/slvs.node. Its provenance tag is recorded but
#      is not the contract gate (MS /rpc/metadata is).
#   5. E2E_TEST_USER_EMAIL/PASSWORD for the Hub admin (or IMODELHUB_ADMIN_* in
#      the root .env). auth.setup only refreshes/logs in (E2E_SKIP_SEED_RESET=1);
#      each spec resets/creates its own B-model documents under the unique
#      runner project below.
#   6. Run serial only: no concurrent Playwright/runner may share this stack.
#      If the Hub returns 429 or the auth session rotates, stop and report.
#      Do not run auth before the operator's cooldown window.
#   7. The direct-RPC positive path (`applyFeatureOp` with full-pin
#      `regionRefs`) is exercised by these specs; it is NOT yet evidenced by
#      the S5 seed pilot (which used the product FeatureDialog only). A red
#      run here is a genuine finding, not a harness skip.
#
# Example (S5 proxy ports; upstream live stack + candidate MS must be running):
#   $env:E2E_HUB_URL          = 'http://127.0.0.1:29100'
#   $env:E2E_MS_URL           = 'http://127.0.0.1:29101'
#   $env:E2E_WA_URL           = 'http://127.0.0.1:29102'
#   $env:E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:29105'
#   $env:SKETCH_V2_E2E_MODE   = 'enforce'
#   $env:SKETCH_V2_STACK_STATE = '<temp>\s5-batch1-stack-state.json'
#   powershell -NoProfile -File scripts/e2e-s5-batch1.ps1
#
# Evidence: JSON + sanitized log under -OutDir
# (default %TEMP%\s5-batch1-e2e-<timestamp>). Tokens and absolute paths are
# redacted. auth.setup's session file is restored to its pre-run bytes in a
# finally block around the Playwright/evidence pipeline.
#
# This runner does not commit, publish, change product code, enable tools or
# claim S5 unblocked/release/QA status.
# ============================================================
[CmdletBinding()]
param(
    [string]$OutDir = '',
    [int]$WebPort = 15322,
    [string]$CandidateDir = '',
    [switch]$SkipCandidateCheck
)
$ErrorActionPreference = 'Stop'

# Node/Playwright emit UTF-8. Decode native output as UTF-8 so evidence (e.g.
# Chinese test titles) is not mojibake'd by the PS 5.1 console code page.
# The test-summary JSON is additionally written by Node directly (see below).
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)

$ExpectedInterfaceVersion = '1.94.0'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$WebDir = Join-Path $RepoRoot 'luban-cad\apps\web'
$SessionFile = Join-Path $WebDir 'playwright\.auth\session.json'
$SharedIfaceFile = Join-Path $RepoRoot 'luban-cad\packages\shared\src\rpc\LubanFeatureRpcInterface.ts'
if ([string]::IsNullOrWhiteSpace($CandidateDir)) {
    $CandidateDir = Join-Path $RepoRoot 'dist-backend\modeling-server-s4c-entityclass-194-candidate'
}
$CandidateDir = [System.IO.Path]::GetFullPath($CandidateDir)
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path $env:TEMP "s5-batch1-e2e-$Stamp"
}
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Fail([string]$Message) {
    Write-Host "ERROR: $Message" -ForegroundColor Red
    exit 1
}

# --- 0a. evidence identity: commit + working-tree provenance + shared version -
$CommitSha = 'unavailable'
try {
    # No 2>$null on native commands: under ErrorActionPreference=Stop, PS 5.1
    # turns redirected native stderr (e.g. git CRLF warnings) into a
    # terminating NativeCommandError and the provenance digest becomes
    # 'unavailable'.
    $CommitSha = ((& git -C $RepoRoot rev-parse HEAD) | Select-Object -First 1).Trim()
    if ($LASTEXITCODE -ne 0) { throw "git rev-parse exited $LASTEXITCODE" }
} catch {
    $CommitSha = 'unavailable'
}

function Get-Sha256Text([string]$Text) {
    if ($null -eq $Text) { $Text = '' }
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
        return ([System.BitConverter]::ToString($sha.ComputeHash($bytes)) -replace '-', '').ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

# This run is often from an uncommitted tree: commit-sha alone does not identify
# the tested bytes. Record dirty status + porcelain digest + tracked diff digest.
$WorktreeDirty = 'unavailable'
$WorktreeStatusCount = 'unavailable'
$WorktreeStatusDigest = 'unavailable'
$WorktreeDiffDigest = 'unavailable'
try {
    $statusLines = @(& git -C $RepoRoot status --porcelain)
    # Native non-zero exits are not terminating under EAP=Stop in PS 5.1;
    # without this check a failed git call would record dirty=false and the
    # SHA256 of empty output (fail-open evidence).
    if ($LASTEXITCODE -ne 0) { throw "git status exited $LASTEXITCODE" }
    $statusText = ($statusLines -join "`n").TrimEnd()
    $WorktreeStatusCount = [string]$statusLines.Count
    if ([string]::IsNullOrWhiteSpace($statusText)) {
        $WorktreeDirty = 'false'
    } else {
        $WorktreeDirty = 'true'
    }
    $WorktreeStatusDigest = Get-Sha256Text $statusText
    $diffLines = @(& git -C $RepoRoot diff HEAD)
    if ($LASTEXITCODE -ne 0) { throw "git diff exited $LASTEXITCODE" }
    $WorktreeDiffDigest = Get-Sha256Text (($diffLines -join "`n").TrimEnd())
} catch {
    # Leave 'unavailable'; the runner-environment evidence records the gap.
}

$SharedInterfaceVersion = 'unavailable'
if (-not (Test-Path -LiteralPath $SharedIfaceFile -PathType Leaf)) {
    Fail "shared LubanFeatureRpcInterface source not found: $SharedIfaceFile"
}
$ifaceMatch = Select-String -LiteralPath $SharedIfaceFile -Pattern 'interfaceVersion\s*=\s*"([^"]+)"' |
    Select-Object -First 1
if ($null -ne $ifaceMatch) {
    $SharedInterfaceVersion = $ifaceMatch.Matches[0].Groups[1].Value
}
if ($SharedInterfaceVersion -ne $ExpectedInterfaceVersion) {
    Fail "shared LubanFeatureRpcInterface.interfaceVersion=$SharedInterfaceVersion but this Batch 1 runner requires $ExpectedInterfaceVersion. Use a paired tree."
}

# --- 0b. web port must not be live / a known e2e port ----------------------
if ($WebPort -le 0) { Fail "WebPort must be a positive integer (got $WebPort)." }
$reservedWebPorts = @(5300, 5301, 5400, 5401, 5402, 5403, 10500, 10501, 10502,
    15300, 15310, 15312, 15313, 15314, 15315, 15316, 15317, 15318, 15319, 15320, 15321)
$reservedWebPorts += 15325..15334
if ($reservedWebPorts -contains $WebPort) {
    Fail "WebPort $WebPort is a live/known e2e port; choose an unused port (default 15322)."
}

function Test-IsLocalOrWildcardHost([string]$HostName) {
    $normalized = $HostName.Trim().TrimStart('[').TrimEnd(']').TrimEnd('.').ToLowerInvariant()
    return @('127.0.0.1', 'localhost', '::1', '0.0.0.0', '::') -contains $normalized
}

# --- 0c. fail closed on missing/live endpoints ------------------------------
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

# --- 0d. required verified stack state (14 output-on gates + fresh high-water)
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
    RPC_SKETCH_V2_MODE                = 'enforce'
    RPC_V2_FIELDS_MODE                = 'enforce'
    SKETCH_V2_CREATE                  = 'on'
    SKETCH_V2_DELETE                  = 'on'
    SKETCH_V2_SOLVER_MODE             = 'worker'
    SKETCH_V2_SHARED_VERTEX_REGIONS   = 'enforce'
    NAMING_V2_ENABLED                 = 'true'
    SKETCH_OUTPUT_RECORD_V105_ENABLED = 'true'
    SKETCH_V2_OUTPUT_MODE             = 'enforce'
    SKETCH_V2_OUTPUT_RPC              = 'on'
    SKETCH_V2_FEATURE_CONSUME         = 'on'
    SKETCH_V2_OUTPUT_UNDO_GROUP       = 'on'
    LUBAN_SOLVER_PROFILE              = 'local-lan'
    LUBAN_SOLVER_MODE                 = 'worker'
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

# --- 0e. candidate artifact tree (never started by this runner) -------------
$candidateMain = Join-Path $CandidateDir 'dist\main.js'
$candidateSlvs = Join-Path $CandidateDir 'native\slvs\build\Release\slvs.node'
$candidateProvenance = Join-Path $CandidateDir 'provenance.public.json'
$candidateTag = 'unavailable'
if (-not $SkipCandidateCheck) {
    if (-not (Test-Path -LiteralPath $candidateMain)) {
        Fail "candidate modeling-server dist\main.js not found at $candidateMain (extract the 1.94 candidate tarball there, pass -CandidateDir, or use -SkipCandidateCheck for a paired source-mode MS)."
    }
    if (-not (Test-Path -LiteralPath $candidateSlvs)) {
        Fail "candidate solver addon not found at $candidateSlvs (pass -CandidateDir, or -SkipCandidateCheck for a paired source-mode MS)."
    }
    if (Test-Path -LiteralPath $candidateProvenance -PathType Leaf) {
        try {
            $provenance = Get-Content -LiteralPath $candidateProvenance -Raw | ConvertFrom-Json
            if ($null -ne $provenance.artifact -and -not [string]::IsNullOrWhiteSpace([string]$provenance.artifact.tag)) {
                $candidateTag = [string]$provenance.artifact.tag
            }
        } catch {
            $candidateTag = 'unreadable'
        }
    }
} else {
    $candidateTag = 'skipped'
}

# --- 0f. source/contract pairing + candidate metadata (must be 1.94.0) ------
$msMetadataUrl = "$($env:E2E_MS_URL)/rpc/metadata"
$msInterfaceVersion = 'unavailable'
$msMetadataText = ''
try {
    $metadata = Invoke-WebRequest -Uri $msMetadataUrl -TimeoutSec 15 -UseBasicParsing
    $msMetadataText = [string]$metadata.Content
    $msMatch = [regex]::Match($msMetadataText, 'LubanFeatureRpcInterface-(\d+\.\d+\.\d+)-')
    if ($msMatch.Success) { $msInterfaceVersion = $msMatch.Groups[1].Value }
} catch {
    Fail "MS /rpc/metadata is not reachable at $msMetadataUrl : $($_.Exception.Message)"
}
if ($msInterfaceVersion -eq 'unavailable') {
    Fail "MS /rpc/metadata did not expose LubanFeatureRpcInterface-<version>; the source/contract pairing cannot be verified."
}
if ($msInterfaceVersion -ne $ExpectedInterfaceVersion) {
    Fail "candidate metadata mismatch: MS /rpc/metadata LubanFeatureRpcInterface=$msInterfaceVersion but Batch 1 requires $ExpectedInterfaceVersion."
}
if ($SharedInterfaceVersion -ne $msInterfaceVersion) {
    Fail "source/contract mismatch: shared LubanFeatureRpcInterface=$SharedInterfaceVersion but MS /rpc/metadata=$msInterfaceVersion. Use a paired MS."
}

# --- 0g. MS health preflight ------------------------------------------------
$msHealthBefore = 'unavailable'
try {
    $msHealthBefore = (Invoke-RestMethod -Uri "$($env:E2E_MS_URL)/health" -TimeoutSec 10 -ErrorAction Stop) |
        ConvertTo-Json -Compress -Depth 8
} catch {
    Fail "candidate modeling-server is not reachable at E2E_MS_URL=$($env:E2E_MS_URL)/health: $($_.Exception.Message)"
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

# auth.setup only refreshes/logs in; each spec resets/creates its own documents.
$env:E2E_SKIP_SEED_RESET = '1'
$env:SKETCH_V2_E2E_MODE = 'enforce'
# Unique project + run-suffixed iModels per invocation (never reuse a prior
# run's rows). The specs read these through s5Batch1ExampleDocumentOptions()/
# s5Batch1BSeedOptions().
if ([string]::IsNullOrWhiteSpace($env:E2E_S5_BATCH1_PROJECT_NAME)) {
    $env:E2E_S5_BATCH1_PROJECT_NAME = "E2E S5 Batch 1 $Stamp"
}
if ([string]::IsNullOrWhiteSpace($env:E2E_S5_BATCH1_NAME_SUFFIX)) {
    $env:E2E_S5_BATCH1_NAME_SUFFIX = $Stamp
}
if ([string]::IsNullOrWhiteSpace($env:E2E_S5_BATCH1_BSEED_IMODEL_NAME)) {
    $env:E2E_S5_BATCH1_BSEED_IMODEL_NAME = "E2E S5 Batch 1 Seed $Stamp"
}
$env:E2E_S5_BATCH1_WEB_PORT = [string]$WebPort
$env:E2E_S5_BATCH1_JSON_OUTPUT = Join-Path $OutDir 's5-batch1-enforce.json'
$env:E2E_S5_BATCH1_OUTPUT_DIR = Join-Path $OutDir 'artifacts-s5-batch1'

# The batch must not overlap another Playwright/runner on the same stack.
if ([string]::IsNullOrWhiteSpace($env:PLAYWRIGHT_WORKERS)) {
    $env:PLAYWRIGHT_WORKERS = '1'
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
    # JSON-quoted keys ("accessToken":"...") are not matched by the key=value
    # pattern above because the closing quote precedes the colon.
    $text = [regex]::Replace($text, '(?i)("(?:[A-Za-z0-9_-]*(?:token|api[_-]?key|password)[A-Za-z0-9_-]*)"\s*:\s*")[^"]{8,}(")', '$1<redacted>$2')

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
$rawLog = Join-Path $OutDir 's5-batch1-enforce.raw.log'
$log = Join-Path $OutDir 's5-batch1-enforce.log'
$envPath = Join-Path $OutDir 'runner-environment.txt'
$teardownPath = Join-Path $OutDir 'teardown.txt'
$gatesPath = Join-Path $OutDir 'candidate-gate-profile.txt'
$stackStateSummaryPath = Join-Path $OutDir 'stack-state-summary.json'
$testSummaryPath = Join-Path $OutDir 'test-summary.json'
$dockerBefore = $null
$dockerAfter = $null
$dockerUnchanged = $false

try {
    if (-not (Wait-PortFree -Port $WebPort -TimeoutSeconds 30)) {
        throw "port $WebPort is still occupied; refusing to start the S5 Batch 1 server"
    }

    function Get-DockerSnapshot {
        # $null = snapshot unavailable/unknown (fail-closed: never report
        # 'unchanged' when docker itself failed). An empty array would be
        # indistinguishable from "docker has zero containers".
        $docker = Get-Command docker -ErrorAction SilentlyContinue
        if ($null -eq $docker) { return $null }
        $lines = @(& docker ps --format '{{.Names}}|{{.Image}}' | Sort-Object)
        if ($LASTEXITCODE -ne 0) { return $null }
        return $lines
    }
    # Non-interference proof: this runner only starts/stops its own Vite server.
    $dockerBefore = Get-DockerSnapshot

    Write-Host "=== S5 Batch 1 v2 seed e2e (web :$WebPort) ===" -ForegroundColor Cyan

    Push-Location $WebDir
    try {
        $cmdLine = 'corepack pnpm@10 exec playwright test --config playwright.s5-batch1.config.ts > "' +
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
    # Node writes the UTF-8 file itself: a PS 5.1 native-output pipeline decodes
    # with the console code page and produced mojibake for Chinese titles.
    $nodeSummaryCode = @'
const fs = require('node:fs');
const reportPath = process.env.E2E_S5_BATCH1_JSON_OUTPUT;
const outPath = process.argv[1];
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const specs = [];
function walk(suite, inheritedFile) {
  const file = suite.file || inheritedFile;
  for (const spec of suite.specs || []) {
    specs.push({ file, title: spec.title, id: spec.id, line: spec.line, ok: spec.ok });
  }
  for (const child of suite.suites || []) walk(child, file);
}
for (const suite of report.suites || []) walk(suite, suite.file || '');
fs.writeFileSync(outPath, JSON.stringify({ stats: report.stats, specs }, null, 2), 'utf8');
'@
    try {
        & node -e $nodeSummaryCode $testSummaryPath
        if ($LASTEXITCODE -ne 0) {
            throw "node test-summary writer exited $LASTEXITCODE"
        }
    } catch {
        Set-Content -LiteralPath $testSummaryPath -Encoding utf8 -Value (
            "test-summary unavailable: $($_.Exception.Message)")
    }
    Protect-Evidence -Path $testSummaryPath

    # Fail closed on the summary composition: Playwright can exit 0 with fewer
    # tests if testMatch narrows or a test is renamed/removed. The expected set
    # is the 6 Batch1 tests plus the auth.setup authenticate step (7 entries).
    try {
        $summary = Get-Content -LiteralPath $testSummaryPath -Raw -Encoding UTF8 | ConvertFrom-Json
        $expectedByFile = [ordered]@{
            'auth.setup.ts'              = 1
            'chamfer-expression.spec.ts' = 1
            'draft-ui.spec.ts'           = 1
            'mirror-face-ui.spec.ts'     = 1
            'move-face-ui.spec.ts'       = 1
            'part-rename.spec.ts'        = 2
        }
        $actualByFile = @{}
        $failedEntries = @()
        foreach ($spec in @($summary.specs)) {
            $file = [System.IO.Path]::GetFileName([string]$spec.file)
            $actualByFile[$file] = 1 + [int]($actualByFile[$file])
            if ($spec.ok -ne $true) {
                $failedEntries += "$($spec.file):$($spec.line) $($spec.title)"
            }
        }
        $problems = @()
        if ($summary.stats.expected -ne 7) { $problems += "expected=$($summary.stats.expected) (want 7)" }
        if ($summary.stats.unexpected -ne 0) { $problems += "unexpected=$($summary.stats.unexpected)" }
        if ($summary.stats.skipped -ne 0) { $problems += "skipped=$($summary.stats.skipped)" }
        if ($summary.stats.flaky -ne 0) { $problems += "flaky=$($summary.stats.flaky)" }
        foreach ($file in $expectedByFile.Keys) {
            $want = [int]$expectedByFile[$file]
            if (-not $actualByFile.ContainsKey($file)) {
                $problems += "missing $file"
            } elseif ([int]$actualByFile[$file] -ne $want) {
                $problems += "$file count=$($actualByFile[$file]) (want $want)"
            }
        }
        foreach ($file in $actualByFile.Keys) {
            if (-not $expectedByFile.Contains($file)) {
                $problems += "unexpected file $file"
            }
        }
        if ($failedEntries.Count -gt 0) { $problems += "failed: $($failedEntries -join '; ')" }
        if ($problems.Count -gt 0) {
            $runExit = 1
            Write-Host "summary composition check failed: $($problems -join '; ')" -ForegroundColor Red
        }
    } catch {
        $runExit = 1
        Write-Host "summary composition check failed: $($_.Exception.Message)" -ForegroundColor Red
    }

    Protect-Evidence -Path $env:E2E_S5_BATCH1_JSON_OUTPUT

    $webPortReleased = Wait-PortFree -Port $WebPort -TimeoutSeconds 30
    if (-not $webPortReleased) {
        Write-Host "port $WebPort is still occupied after the Playwright run" -ForegroundColor Red
        $runExit = 1
    }

    # --- 3. cleanup / evidence ------------------------------------------------
    $artifactDir = $env:E2E_S5_BATCH1_OUTPUT_DIR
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

    $dockerAfter = Get-DockerSnapshot
    $dockerUnchanged = $false
    if ($null -ne $dockerBefore -and $null -ne $dockerAfter) {
        $dockerUnchanged = (($dockerBefore -join "`n") -eq ($dockerAfter -join "`n"))
    }
    $msHealthAfter = 'unavailable'
    try {
        $msHealthAfter = (Invoke-RestMethod -Uri "$($env:E2E_MS_URL)/health" -TimeoutSec 10 -ErrorAction Stop) |
            ConvertTo-Json -Compress -Depth 8
    } catch {
        $msHealthAfter = "unavailable: $($_.Exception.Message)"
    }

    # Stack-state evidence is a sanitized summary only: the raw file's
    # highWaterDir may be an arbitrary absolute path and is never copied.
    $flagSummary = [ordered]@{}
    foreach ($name in $expectedStackFlags.Keys) {
        $flagSummary[$name] = [string]$flagValues[$name]
    }
    [ordered]@{
        flags = $flagSummary
        highWaterDir = '<redacted>'
        highWaterEntryCount = $highWaterEntries.Count
        startedAt = $stackStartedAt
        checkedAt = (Get-Date).ToUniversalTime().ToString('o')
    } | ConvertTo-Json -Depth 5 |
        Set-Content -LiteralPath $stackStateSummaryPath -Encoding utf8

    Set-Content -LiteralPath $envPath -Encoding utf8 -Value @(
        "S5 Batch 1 v2 seed e2e runner evidence ($Stamp)",
        "commit-sha=$CommitSha",
        "worktree-dirty=$WorktreeDirty",
        "worktree-status-file-count=$WorktreeStatusCount",
        "worktree-status-porcelain-sha256=$WorktreeStatusDigest",
        "worktree-diff-HEAD-sha256=$WorktreeDiffDigest",
        "worktree-provenance-note=commit-sha alone does not identify an uncommitted tree; dirty status + porcelain digest + tracked git diff HEAD digest are recorded; untracked file contents are not hashed beyond the status list",
        "shared-LubanFeatureRpcInterface-interfaceVersion=$SharedInterfaceVersion",
        "expected-interface-version=$ExpectedInterfaceVersion",
        "ms-rpc-metadata-interfaceVersion=$msInterfaceVersion",
        "candidate-artifact-tag=$candidateTag",
        "environment=web isolated Vite :$WebPort; Hub/WA/Azurite release stack via proxies 29100/29102/29105; modeling-server candidate host :5401 via proxy 29101",
        "isolation-claim=none (no isolated stack, no fresh database; unique self-created Hub project/documents only)",
        "candidate-gate-profile-source=SKETCH_V2_STACK_STATE (machine-checked 14 flags + fresh highWaterDir)",
        "stack-started-at=$stackStartedAt",
        "seed-project-retention=unique Hub project/iModel rows retained for evidence/debugging (see teardown)",
        "test-summary=$testSummaryPath",
        "SKETCH_V2_E2E_MODE=enforce",
        "E2E_S5_BATCH1_PROJECT_NAME=$($env:E2E_S5_BATCH1_PROJECT_NAME)",
        "E2E_S5_BATCH1_NAME_SUFFIX=$($env:E2E_S5_BATCH1_NAME_SUFFIX)",
        "E2E_S5_BATCH1_BSEED_IMODEL_NAME=$($env:E2E_S5_BATCH1_BSEED_IMODEL_NAME)",
        "E2E_S5_BATCH1_WEB_PORT=$WebPort",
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
        "docker-containers-before=$(if ($null -eq $dockerBefore) { 'unavailable' } else { $dockerBefore.Count })",
        "docker-containers-after=$(if ($null -eq $dockerAfter) { 'unavailable' } else { $dockerAfter.Count })",
        "docker-containers=$(if ($null -eq $dockerAfter) { 'unavailable' } else { $dockerAfter -join ';' })"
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
        "Batch 1 specs:",
        "  - e2e/draft-ui.spec.ts, e2e/move-face-ui.spec.ts, e2e/mirror-face-ui.spec.ts,",
        "    e2e/part-rename.spec.ts (2 tests), e2e/chamfer-expression.spec.ts.",
        "  - V1 sketch writes must stay at zero; the seed is createSketchV2 +",
        "    applySketchEdit and the extrude consumes full-pin RegionRefV2.",
        "",
        "Seed retention:",
        "  - unique project retained: $($env:E2E_S5_BATCH1_PROJECT_NAME)",
        "  - run-suffixed example iModels: E2E - Draft UI / E2E - Move Face UI /",
        "    E2E - Mirror Face UI / E2E - Part Rename / E2E - Feature Rename + suffix",
        "    $($env:E2E_S5_BATCH1_NAME_SUFFIX)",
        "  - B-model seed iModel: $($env:E2E_S5_BATCH1_BSEED_IMODEL_NAME)",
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
        "External stack teardown (operator step; the runner never starts/stops Docker, the MS or the proxy):",
        "  - stop the candidate modeling-server host process and its SolverWorkerMain child",
        "  - stop the local TCP proxy used for the E2E_* URLs (if any)",
        "  - verify the live stack containers captured above are still running",
        "  - project: $($env:E2E_S5_BATCH1_PROJECT_NAME) / B-seed iModel: $($env:E2E_S5_BATCH1_BSEED_IMODEL_NAME)"
    )
    Set-Content -LiteralPath $gatesPath -Encoding utf8 -Value @(
        "Machine-checked candidate MS profile (source: SKETCH_V2_STACK_STATE at $Stamp):",
        "  commit-sha=$CommitSha",
        "  worktree-dirty=$WorktreeDirty",
        "  worktree-status-porcelain-sha256=$WorktreeStatusDigest",
        "  worktree-diff-HEAD-sha256=$WorktreeDiffDigest",
        "  shared-LubanFeatureRpcInterface-interfaceVersion=$SharedInterfaceVersion",
        "  expected-interface-version=$ExpectedInterfaceVersion",
        "  ms-rpc-metadata=$msMetadataUrl",
        "  ms-interfaceVersion=$msInterfaceVersion",
        "  candidate-artifact-tag=$candidateTag",
        "  stack-started-at=$stackStartedAt",
        "  highWaterDir=<redacted by sanitizer; machine-checked empty>",
        "  14 required flags (all exact):",
        "    RPC_SKETCH_V2_MODE=enforce",
        "    RPC_V2_FIELDS_MODE=enforce",
        "    SKETCH_V2_CREATE=on",
        "    SKETCH_V2_DELETE=on",
        "    SKETCH_V2_SOLVER_MODE=worker",
        "    SKETCH_V2_SHARED_VERTEX_REGIONS=enforce",
        "    NAMING_V2_ENABLED=true",
        "    SKETCH_OUTPUT_RECORD_V105_ENABLED=true",
        "    SKETCH_V2_OUTPUT_MODE=enforce",
        "    SKETCH_V2_OUTPUT_RPC=on",
        "    SKETCH_V2_FEATURE_CONSUME=on",
        "    SKETCH_V2_OUTPUT_UNDO_GROUP=on",
        "    LUBAN_SOLVER_PROFILE=local-lan",
        "    LUBAN_SOLVER_MODE=worker",
        "ms-health=$msHealthBefore"
    )
    Protect-Evidence -Path $envPath
    Protect-Evidence -Path $teardownPath
    Protect-Evidence -Path $gatesPath
    Protect-Evidence -Path $stackStateSummaryPath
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
