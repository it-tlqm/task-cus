# ==============================================================================
# DANG KY LICH SAO LUU TU DONG HANG NGAY (Windows Task Scheduler - User-level)
# ==============================================================================
# Chay 1 lan:
#   powershell -ExecutionPolicy Bypass -File scripts\setup-daily-backup-task.ps1
# ==============================================================================

param (
    [string]$TaskName = "Talung-Prod-Daily-Backup",
    [string]$RunAt = "23:30",
    [string]$RepoDir = "D:\thanhnx\OpenCode\talung-integration",
    [string]$BackupDir = "D:\talung-backups\production",
    [int]$RetentionDays = 30
)

$ErrorActionPreference = "Stop"
$scriptPath = Join-Path $RepoDir "scripts\backup-production.ps1"
if (-not (Test-Path $scriptPath)) {
    Write-Error "Khong tim thay $scriptPath"
    exit 1
}

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$logPath = Join-Path $BackupDir "scheduled-backup.log"
$cmd = "& '$scriptPath' -BackupDir '$BackupDir' -RetentionDays $RetentionDays *>> '$logPath'"
$arg = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"$cmd`""

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $arg -WorkingDirectory $RepoDir
$trigger = New-ScheduledTaskTrigger -Daily -At $RunAt
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 20)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description "Sao luu tu dong hang ngay CSDL Production task-cus (Supabase -> D:\talung-backups\production)" -Force | Out-Null

$t = Get-ScheduledTask -TaskName $TaskName
Write-Host ">> [OK] Da dang ky lich sao luu tu dong '$($t.TaskName)' luc $RunAt hang ngay (State=$($t.State))." -ForegroundColor Green
Write-Host ">> Log ghi tai: $logPath"
