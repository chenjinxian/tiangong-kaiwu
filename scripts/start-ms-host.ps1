# ============================================================
# start-ms-host.ps1 — 宿主形态启动 modeling-server（预裁决回退形态）
#
# 形态裁决：MS 以宿主进程运行（默认 :5401，读根 .env 的 PORT；容器化不可行：
# link: 依赖 + 本地编译 imodeljs 原生库不可入 Linux 容器）。根 compose 的
# nginx/WA 经 host.docker.internal:5401 访问本进程。
#
# 双模式（后端私有化 2026-10-01：MS 源码在私有仓 luban-backend）：
#   产物模式（默认）：跑 dist-backend\modeling-server 预构建产物
#     （scripts/fetch-backend.ps1 从 Releases 拉取），零 install/build，
#     node 直启 dist\main.js。
#   源码模式（-Source <私有仓>\modeling-server）：私有仓检出者专用，
#     保留 install/build/start 全流程（corepack pnpm@10）。
#
# 用法:
#   powershell -File scripts/start-ms-host.ps1              # 产物模式，前台 node dist
#   powershell -File scripts/start-ms-host.ps1 -Detach      # 产物模式，后台 + 日志文件
#   powershell -File scripts/start-ms-host.ps1 -Mode prod -Source <私有 backend 检出>\modeling-server
# 配置: 仓库根 .env（缺失时先跑 scripts/generate-env.ps1；MS 对缺失密钥自身
#       fail-fast）。MS config 自身会从 dist 向上查找并加载根 .env
#       （process.loadEnvFile；已有环境变量优先）；本脚本仍显式校验 N10/D27
#       LUBAN_SOLVER_PROFILE 并注入子进程环境，缺失/空串/未知值即拒绝启动。
# ============================================================
[CmdletBinding()]
param(
    [ValidateSet('dev', 'prod')]
    [string]$Mode = 'dev',
    [switch]$Detach,
    [string]$Source = ''
)
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$EnvFile  = Join-Path $RepoRoot '.env'
$LogFile  = Join-Path $env:TEMP 'luban-cad-modeling-server.log'

# --- 0. 形态分流（产物模式 = 默认；源码模式 = -Source 指私有仓检出）---
if ($Source) {
    # 源码模式：$MsDir 即私有仓 modeling-server 检出根
    $MsDir = $Source
    if (-not (Test-Path (Join-Path $MsDir 'package.json'))) {
        throw "源码模式目录无效: $MsDir（缺 package.json）——应指向 luban-backend 的 modeling-server 检出根"
    }
} else {
    # 产物模式（默认）：dist-backend\modeling-server，零 install/build
    $MsDir = Join-Path $RepoRoot 'dist-backend\modeling-server'
    if (-not (Test-Path (Join-Path $MsDir 'dist\main.js'))) {
        throw "产物未就绪: $MsDir — 先跑 powershell -File scripts\fetch-backend.ps1（或 -Source 指私有仓 modeling-server 走源码模式）"
    }
    # 依赖实例去重（幂等，2026-10-10 风暴根因修复）：旧产物树 tgz dereference
    # 产生多份 @itwin 实例 → instanceof 跨拷贝失败 → 求值恒败风暴。fetch-backend
    # 解压后已调；此处兜底已拉取未愈合的树。
    & (Join-Path $PSScriptRoot 'dedupe-artifact-deps.ps1') -MsDir $MsDir
}

# --- 1. 根 .env 前置检查（密钥完整性由 MS config.ts 自身 fail-fast）---
if (-not (Test-Path $EnvFile)) {
    Write-Host "缺仓库根 .env：先运行 powershell -File scripts/generate-env.ps1" -ForegroundColor Red
    exit 1
}

# 端口唯一事实源：根 .env 的 PORT（重排后默认 5401；避开 itwinjs-core 3000/3001/5000/8080）
$MsPort = '5401'
foreach ($line in Get-Content $EnvFile) {
    if ($line -match '^\s*PORT\s*=\s*(\d+)\s*$') { $MsPort = $Matches[1]; break }
}

# --- 1.5 N10/D27：本地/LAN 求解容量档（显式选择；缺失/空/未知 fail-closed）---
# MS config 会从 dist 向上探测根 .env（process.loadEnvFile；已有环境变量优先），
# 此处显式校验并注入 process env，避免目录布局变化时静默回落到生产云默认。
$SolverProfile = $null
foreach ($line in Get-Content $EnvFile) {
    if ($line -cmatch '^\s*LUBAN_SOLVER_PROFILE\s*=\s*(.*)$') { $SolverProfile = $Matches[1].Trim(); break }
}
if ($null -eq $SolverProfile) {
    Write-Host "根 .env 缺少 LUBAN_SOLVER_PROFILE：本地/LAN 必须显式选择 single-user|local-lan。重跑 scripts/generate-env.ps1（写入 local-lan）或手工补键。" -ForegroundColor Red
    exit 1
}
if ($SolverProfile.Length -ge 2) {
    $first = $SolverProfile.Substring(0, 1)
    $last = $SolverProfile.Substring($SolverProfile.Length - 1, 1)
    if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
        $SolverProfile = $SolverProfile.Substring(1, $SolverProfile.Length - 2).Trim()
    }
}
if ($SolverProfile.Length -eq 0 -or @('single-user', 'local-lan') -cnotcontains $SolverProfile) {
    Write-Host "LUBAN_SOLVER_PROFILE 非法：只接受 single-user|local-lan（空串/未知值 fail-closed）。" -ForegroundColor Red
    exit 1
}
$env:LUBAN_SOLVER_PROFILE = $SolverProfile
Write-Host "求解容量档（N10/D27）: $SolverProfile" -ForegroundColor DarkGray

# --- 1.6 G1 X-20：本地/LAN Stage 1 空闲 WS 会话复验间隔 ---
# MS 上游缺省 30000ms；Stage 1 本地/LAN 缺省收紧到 5000ms（≤5s 目标，探针
# 延迟另计），允许根 .env 显式覆盖。空串/非法值 fail-closed，避免静默落回
# 30s 窗口。容器形态由 env_file 读取同一键（generate-env 已写入）。
$WsRevalidate = '5000'
foreach ($line in Get-Content $EnvFile) {
    if ($line -cmatch '^\s*WS_AUTH_REVALIDATE_INTERVAL_MS\s*=\s*(.*)$') { $WsRevalidate = $Matches[1].Trim(); break }
}
if ($WsRevalidate.Length -ge 2) {
    $first = $WsRevalidate.Substring(0, 1)
    $last = $WsRevalidate.Substring($WsRevalidate.Length - 1, 1)
    if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
        $WsRevalidate = $WsRevalidate.Substring(1, $WsRevalidate.Length - 2).Trim()
    }
}
$WsRevalidateInt = 0
if (-not [int]::TryParse($WsRevalidate, [ref]$WsRevalidateInt) -or $WsRevalidateInt -lt 1000 -or $WsRevalidateInt -gt 300000) {
    Write-Host "WS_AUTH_REVALIDATE_INTERVAL_MS 非法：只接受 1000..300000 的整数（空串/未知值 fail-closed）。" -ForegroundColor Red
    exit 1
}
$env:WS_AUTH_REVALIDATE_INTERVAL_MS = [string]$WsRevalidateInt
Write-Host "WS 会话复验间隔（G1 X-20）: $WsRevalidateInt ms" -ForegroundColor DarkGray

# --- 2. 启动 ---
if (-not $Source) {
    # 产物模式：跳过 install/build，node 直启预构建 dist（不依赖 corepack/pnpm）
    if ($Mode -eq 'dev') {
        Write-Host "（产物模式忽略 -Mode dev：产物即构建结果，node 直启 dist）" -ForegroundColor DarkGray
    }
    Write-Host "modeling-server（产物，宿主形态）启动中 ... 端口 $MsPort" -ForegroundColor Cyan
    if ($Detach) {
        $proc = Start-Process -FilePath 'node' -ArgumentList 'dist\main.js' `
            -WorkingDirectory $MsDir -WindowStyle Hidden `
            -RedirectStandardOutput $LogFile -RedirectStandardError "$LogFile.err" -PassThru
        Set-Content -Path (Join-Path $env:TEMP 'luban-cad-modeling-server.pid') -Value $proc.Id -Encoding ascii
        Write-Host "已后台启动（PID $($proc.Id)），日志: $LogFile"
    } else {
        Push-Location $MsDir
        try { node '.\dist\main.js' } finally { Pop-Location }
    }
} else {
    # 源码模式：install/build/start 全流程（私有仓检出）
    if (-not (Test-Path (Join-Path $MsDir 'node_modules'))) {
        Write-Host "modeling-server 依赖未安装，执行 corepack pnpm@10 install ..." -ForegroundColor Yellow
        Push-Location $MsDir
        $env:CI = 'true'
        corepack pnpm@10 install
        Pop-Location
    }

    $argList = if ($Mode -eq 'prod') {
        if (-not (Test-Path (Join-Path $MsDir 'dist/main.js'))) {
            Push-Location $MsDir
            try {
                corepack pnpm@10 run build
                # PS5.1 不会因原生命令非零退出码自动中止：构建失败必须显式停（勿带坏产物启动）
                if ($LASTEXITCODE -ne 0) { Write-Error 'modeling-server build failed'; exit 1 }
            } finally { Pop-Location }
        }
        @('run', 'start')
    } else {
        @('run', 'dev')
    }

    Write-Host "modeling-server（$Mode，源码模式）启动中 ... 端口 $MsPort" -ForegroundColor Cyan
    if ($Detach) {
        $proc = Start-Process -FilePath 'corepack' -ArgumentList (@('pnpm@10') + $argList) `
            -WorkingDirectory $MsDir -WindowStyle Hidden `
            -RedirectStandardOutput $LogFile -RedirectStandardError "$LogFile.err" -PassThru
        Set-Content -Path (Join-Path $env:TEMP 'luban-cad-modeling-server.pid') -Value $proc.Id -Encoding ascii
        Write-Host "已后台启动（PID $($proc.Id)），日志: $LogFile"
    } else {
        Push-Location $MsDir
        try { corepack pnpm@10 @argList } finally { Pop-Location }
    }
}

# --- 3. 健康等待（Detach 模式；前台模式由用户自行观察输出）---
if ($Detach) {
    $ok = $false
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Seconds 2
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:$MsPort/health" -UseBasicParsing -TimeoutSec 2
            if ($r.StatusCode -eq 200) { $ok = $true; break }
        } catch { }
    }
    if ($ok) {
        Write-Host "modeling-server 健康: http://127.0.0.1:$MsPort/health (200)" -ForegroundColor Green
    } else {
        Write-Host "60 秒内 /health 未就绪，查看日志: $LogFile" -ForegroundColor Red
        exit 1
    }
}
