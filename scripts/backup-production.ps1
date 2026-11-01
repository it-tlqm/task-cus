# ==============================================================================
# SAO LUU LOGICAL PRODUCTION - TALUNG-CUS-WORK (Supabase)
# ==============================================================================
# Chay tren may van hanh da dang nhap `sbc` (tai khoan cong ty) va da link project.
# Khong ghi mat khau/connection string vao repo.
#
#   powershell -ExecutionPolicy Bypass -File scripts\backup-production.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\backup-production.ps1 -RetentionDays 60
#
# Ket qua moi lan chay (2 file, phai giu ca 2):
#   talung_prod_<yyyyMMdd_HHmmss>_schema.sql
#   talung_prod_<yyyyMMdd_HHmmss>_data.sql
#   talung_prod_<yyyyMMdd_HHmmss>.sha256  (ma cua ca 2 file)
#
# Phuc hoi: chay file _schema.sql truoc, sau do _data.sql.
# ==============================================================================

param (
    [string]$BackupDir = "D:\talung-backups\production",
    [string]$ProjectRef = "ekswvjbpqblssxcdwagi",
    [int]$RetentionDays = 30
)

$ErrorActionPreference = "Stop"
$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$SchemaFile = Join-Path $BackupDir "talung_prod_${Timestamp}_schema.sql"
$DataFile = Join-Path $BackupDir "talung_prod_${Timestamp}_data.sql"
$HashFile = Join-Path $BackupDir "talung_prod_${Timestamp}.sha256"

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host ">> [$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Sao luu Production $ProjectRef" -ForegroundColor Green
Write-Host ">> Dich: $BackupDir"

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

try {
    # 1) Schema (chi doc)
    sbc db dump --linked --project-ref $ProjectRef --file $SchemaFile
    $schemaExit = $LASTEXITCODE

    # 2) Du lieu (chi doc)
    sbc db dump --linked --project-ref $ProjectRef --data-only --file $DataFile
    $dataExit = $LASTEXITCODE

    if (-not (Test-Path $SchemaFile)) { throw "Khong tao duoc file schema." }
    if (-not (Test-Path $DataFile)) { throw "Khong tao duoc file du lieu." }

    $schemaInfo = Get-Item $SchemaFile
    $dataInfo = Get-Item $DataFile
    if ($schemaInfo.Length -lt 10240) {
        throw "File schema qua nho ($($schemaInfo.Length) bytes) - kiem tra lai ket noi/pg_dump."
    }
    if ($dataInfo.Length -lt 10240) {
        throw "File du lieu qua nho ($($dataInfo.Length) bytes) - kiem tra lai quyen doc du lieu."
    }

    $schemaHash = (Get-FileHash -Path $SchemaFile -Algorithm SHA256).Hash.ToLower()
    $dataHash = (Get-FileHash -Path $DataFile -Algorithm SHA256).Hash.ToLower()
    $lines = @(
        ($schemaHash + "  " + $schemaInfo.Name),
        ($dataHash + "  " + $dataInfo.Name)
    )
    Set-Content -Path $HashFile -Value $lines -Encoding ASCII

    Write-Host ">> [THANH CONG] schema $($schemaInfo.Length) bytes | data $($dataInfo.Length) bytes" -ForegroundColor Green
    Write-Host ">> SHA-256 schema: $schemaHash"
    Write-Host ">> SHA-256 data  : $dataHash"
    if ($schemaExit -ne 0 -or $dataExit -ne 0) {
        Write-Warning ">> Supabase CLI tra ma loi ($schemaExit/$dataExit) nhung file da tao hop le - kiem tra log neu file bat thuong."
    }

    $limitDate = (Get-Date).AddDays(-1 * $RetentionDays)
    Get-ChildItem -Path $BackupDir -Filter "talung_prod_*_schema.sql" |
        Where-Object { $_.LastWriteTime -lt $limitDate } |
        ForEach-Object {
            $base = $_.FullName.Substring(0, $_.FullName.Length - "_schema.sql".Length)
            Remove-Item ($base + "_schema.sql") -Force -ErrorAction SilentlyContinue
            Remove-Item ($base + "_data.sql") -Force -ErrorAction SilentlyContinue
            Remove-Item ($base + ".sha256") -Force -ErrorAction SilentlyContinue
            Write-Host ">> Da xoa ban sao luu het han: $($_.Name)" -ForegroundColor Yellow
        }
} catch {
    Write-Error ">> Loi sao luu: $_"
    exit 1
}

Write-Host ">> [$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Hoan tat." -ForegroundColor Cyan
exit 0
