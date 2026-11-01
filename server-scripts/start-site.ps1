<#
  长征 · 重走长征路 —— 一键启动网站（服务器端）

  双击桌面上的「启动长征网站」即可。做的事：
    1. 检查 8088 / 8899 是否已经在线
    2. 不在线的就触发对应的计划任务（ChangzhengMain / ChangzhengComments）
    3. 等待并复查，最后打印访问地址

  计划任务已配开机自启，正常情况下开完机网站就在跑；
  这个脚本是给你「想确认一下」或「手动拉起来」时用的。

  注：任务状态用 Get-ScheduledTask 读（State 是枚举值 Running / Ready，
      与系统语言无关）；早先用 schtasks /query 解析 "Status:"，
      在中文系统上匹配不到，会误报「未找到」。
#>

$ErrorActionPreference = 'Continue'
$Host.UI.RawUI.WindowTitle = '长征网站 - 启动/检查'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

function Test-Port([int]$port) {
    try {
        return [bool](Test-NetConnection -ComputerName 127.0.0.1 -Port $port -InformationLevel Quiet -WarningAction SilentlyContinue)
    } catch {
        return $false
    }
}

function Show-Status {
    $m = Test-Port 8088
    $c = Test-Port 8899
    Write-Host ''
    if ($m) { Write-Host '  [OK]   主站 8088         已在线' -ForegroundColor Green }
    else { Write-Host '  [!!]   主站 8088         未启动' -ForegroundColor Red }
    if ($c) { Write-Host '  [OK]   留言服务 8899     已在线' -ForegroundColor Green }
    else { Write-Host '  [!!]   留言服务 8899     未启动' -ForegroundColor Red }
    return @{ Main = $m; Comments = $c }
}

function Get-TaskState([string]$name) {
    try {
        $t = Get-ScheduledTask -TaskName $name -ErrorAction Stop
        return [string]$t.State
    } catch {
        return '未找到'
    }
}

Write-Host ''
Write-Host '  ============================================' -ForegroundColor DarkYellow
Write-Host '    长征 · 重走长征路 —— 网站启动 / 状态检查' -ForegroundColor Yellow
Write-Host '  ============================================' -ForegroundColor DarkYellow

Write-Host ''
Write-Host '  [1/3] 检查当前状态 ...' -ForegroundColor Cyan
$st = Show-Status

if ($st.Main -and $st.Comments) {
    Write-Host ''
    Write-Host '  [2/3] 两个服务都在运行，无需启动。' -ForegroundColor Green
} else {
    Write-Host ''
    Write-Host '  [2/3] 正在启动缺失的服务 ...' -ForegroundColor Cyan
    if (-not $st.Main) {
        Write-Host '        触发 ChangzhengMain ...' -ForegroundColor DarkGray
        try { Start-ScheduledTask -TaskName 'ChangzhengMain' -ErrorAction Stop } catch { schtasks /run /tn ChangzhengMain | Out-Null }
    }
    if (-not $st.Comments) {
        Write-Host '        触发 ChangzhengComments ...' -ForegroundColor DarkGray
        try { Start-ScheduledTask -TaskName 'ChangzhengComments' -ErrorAction Stop } catch { schtasks /run /tn ChangzhengComments | Out-Null }
    }
    Write-Host '        等待 15 秒 ...' -ForegroundColor DarkGray
    Start-Sleep -Seconds 15
    Write-Host ''
    Write-Host '  [3/3] 复查 ...' -ForegroundColor Cyan
    $st = Show-Status
}

Write-Host ''
Write-Host '  计划任务（应为 Running；不是的话开机不会自启）:' -ForegroundColor DarkGray
foreach ($t in @('ChangzhengMain', 'ChangzhengComments')) {
    $s = Get-TaskState $t
    $color = if ($s -eq 'Running') { 'Green' } else { 'Yellow' }
    Write-Host ("    {0,-22} {1}" -f $t, $s) -ForegroundColor $color
}

Write-Host ''
Write-Host '  ============================================' -ForegroundColor DarkYellow
Write-Host '    访问地址' -ForegroundColor Yellow
Write-Host '  ============================================' -ForegroundColor DarkYellow
Write-Host '    学生登录    http://192.168.199.251:8088/?login=1'
Write-Host '    免登录演示  http://192.168.199.251:8088/?demo=1'
Write-Host '    专题站      http://192.168.199.251:8088/competition-timeline/'
Write-Host '    管理后台    http://127.0.0.1:8899/admin   (只能在这台机器上打开)'
Write-Host ''
Write-Host '    管理员账号  admin / NjavnZqJavuQ'
Write-Host ''
Write-Host '  按任意键关闭窗口 ...' -ForegroundColor DarkGray
try { $null = $Host.UI.RawUI.ReadKey('NoEcho,IncludeKeyDown') } catch { }
