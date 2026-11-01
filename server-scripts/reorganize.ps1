<#
  把 C:\ 根目录下散落的启动/守护脚本收进 C:\changzheng-tools\

  顺序很重要：
    1. 先停两个计划任务 + 杀 node（否则 cmd/log 文件被占用，移动会失败）
    2. 建目录，移动文件
    3. 改脚本内部的日志路径（原来写死 C:\cz-main.log）
    4. 改两个计划任务的执行命令
    5. 重建桌面快捷方式
    6. 重新启动并验证

  该脚本自身放在 C:\reorganize.ps1，不在移动名单里，所以不会被搬走。
#>

$ErrorActionPreference = 'Continue'
$Tools = 'C:\changzheng-tools'
$log = 'C:\reorganize.log'
"" | Out-File $log -Encoding utf8 -Force

function Say($msg) {
    Write-Host $msg
    Add-Content -Path $log -Value $msg -Encoding utf8
}

Say '=== reorganize start ==='

# ---------- 1. 停服务 ----------
Say '1. stopping scheduled tasks and node'
foreach ($t in @('ChangzhengMain', 'ChangzhengComments')) {
    try { Stop-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue } catch { }
    schtasks /end /tn $t 2>&1 | Out-Null
}
Start-Sleep -Seconds 2
taskkill /F /IM node.exe 2>&1 | Out-Null
Start-Sleep -Seconds 3
Say '   stopped'

# ---------- 2. 目录 + 移动 ----------
Say '2. creating folder and moving files'
if (-not (Test-Path $Tools)) { New-Item -ItemType Directory -Path $Tools -Force | Out-Null }

$files = @(
    'guard-main.cmd',
    'guard-comments.cmd',
    'start-changzheng.cmd',
    'start-site.cmd',
    'start-site.ps1',
    'cz-main.log',
    'cz-comments.log'
)
foreach ($f in $files) {
    $src = Join-Path 'C:\' $f
    $dst = Join-Path $Tools $f
    if (Test-Path $src) {
        try {
            Move-Item -Path $src -Destination $dst -Force -ErrorAction Stop
            Say ("   moved " + $f)
        } catch {
            Say ("   FAIL move " + $f + " -> " + $_.Exception.Message)
        }
    } else {
        Say ("   skip " + $f + " (not found)")
    }
}

# 残留的测试文件直接删
if (Test-Path 'C:\start-test.txt') {
    try { Remove-Item 'C:\start-test.txt' -Force -ErrorAction Stop; Say '   deleted start-test.txt' }
    catch { Say '   FAIL delete start-test.txt' }
}

# ---------- 3. 改脚本里的日志路径 ----------
Say '3. rewriting log paths inside guard scripts'
foreach ($pair in @(
    @{ f = 'guard-main.cmd'; old = 'C:\cz-main.log'; new = 'C:\changzheng-tools\cz-main.log' },
    @{ f = 'guard-comments.cmd'; old = 'C:\cz-comments.log'; new = 'C:\changzheng-tools\cz-comments.log' }
)) {
    $p = Join-Path $Tools $pair.f
    if (Test-Path $p) {
        try {
            $t = Get-Content $p -Raw -Encoding Default
            if ($t -like "*$($pair.old)*") {
                $t = $t.Replace($pair.old, $pair.new)
                # 保持 GBK + CRLF（cmd 要求）
                $t = ($t -replace "`r`n", "`n" -replace "`n", "`r`n")
                [System.IO.File]::WriteAllText($p, $t, [System.Text.Encoding]::GetEncoding('GB2312'))
                Say ("   rewrote " + $pair.f)
            } else {
                Say ("   " + $pair.f + " already points to new path")
            }
        } catch {
            Say ("   FAIL rewrite " + $pair.f + " -> " + $_.Exception.Message)
        }
    }
}

# ---------- 4. 改计划任务 ----------
Say '4. updating scheduled tasks'
$r1 = schtasks /change /tn ChangzhengMain /tr "C:\changzheng-tools\guard-main.cmd" 2>&1
Say ('   ChangzhengMain: ' + ($r1 -join ' '))
$r2 = schtasks /change /tn ChangzhengComments /tr "C:\changzheng-tools\guard-comments.cmd" 2>&1
Say ('   ChangzhengComments: ' + ($r2 -join ' '))

# ---------- 5. 重建快捷方式 ----------
Say '5. recreating desktop shortcuts'
try {
    $ws = New-Object -ComObject WScript.Shell
    foreach ($dir in @("$env:PUBLIC\Desktop", "$env:USERPROFILE\Desktop")) {
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        $lnk = Join-Path $dir '启动长征网站.lnk'
        $sc = $ws.CreateShortcut($lnk)
        $sc.TargetPath = 'C:\changzheng-tools\start-site.cmd'
        $sc.WorkingDirectory = 'C:\changzheng-tools'
        $sc.Description = '启动长征网站服务（8088 / 8899）'
        $sc.IconLocation = 'C:\changzheng-runtime\node.exe,0'
        $sc.Save()
        Say ('   OK ' + $lnk)
    }
} catch {
    Say ('   FAIL shortcut: ' + $_.Exception.Message)
}

# ---------- 6. 启动 ----------
Say '6. starting services'
schtasks /run /tn ChangzhengMain 2>&1 | Out-Null
schtasks /run /tn ChangzhengComments 2>&1 | Out-Null
Start-Sleep -Seconds 12

foreach ($port in @(8088, 8899)) {
    $ok = $false
    try {
        $ok = [bool](Test-NetConnection -ComputerName 127.0.0.1 -Port $port -InformationLevel Quiet -WarningAction SilentlyContinue)
    } catch { }
    Say ("   port " + $port + " : " + $(if ($ok) { 'LISTENING' } else { 'DOWN' }))
}

Say '=== reorganize done ==='
