# ==============================================================================
# PHUC HOI & KIEM CHUNG BAN SAO LUU - TALUNG-CUS-WORK
# ==============================================================================
# Mac dinh CHI CHAY CHE DO KIEM CHUNG (DryRun): xac minh SHA-256 + cau truc file.
# De nap that vao DB dich (LUON thu vao DB nhap truoc, KHONG nap truc tiep de Prod):
#
#   powershell -ExecutionPolicy Bypass -File scripts\restore-production.ps1 `
#     -Timestamp 20261216_002713 -Apply -TargetDbUrl "postgresql://..."
#
# Luu y: pg_dump canh bao FK vong (org_units, plan_items, personal_work_items, tasks),
# nen script tu boc file data voi `SET session_replication_role = 'replica';`
# trong 1 phien nap sach roi tra lai `'origin'`.
# ==============================================================================

param (
    [string]$BackupDir = "D:\talung-backups\production",
    [string]$Timestamp = "",
    [switch]$Apply,
    [string]$TargetDbUrl = "",
    [switch]$AllowProductionRestore
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($Timestamp)) {
    $latest = Get-ChildItem -Path $BackupDir -Filter "talung_prod_*_schema.sql" |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $latest) {
        Write-Error "Khong tim thay ban sao luu nao trong $BackupDir"
        exit 1
    }
    $Timestamp = $latest.Name -replace '^talung_prod_', '' -replace '_schema\.sql$', ''
}

$SchemaFile = Join-Path $BackupDir "talung_prod_${Timestamp}_schema.sql"
$DataFile   = Join-Path $BackupDir "talung_prod_${Timestamp}_data.sql"
$HashFile   = Join-Path $BackupDir "talung_prod_${Timestamp}.sha256"

foreach ($f in @($SchemaFile, $DataFile, $HashFile)) {
    if (-not (Test-Path $f)) {
        Write-Error "Thieu tep sao luu bat buoc: $f"
        exit 1
    }
}

Write-Host "=== Kiem chung SHA-256 ban sao luu $Timestamp ===" -ForegroundColor Cyan
$expected = @{}
Get-Content $HashFile | ForEach-Object {
    if ($_ -match '^([0-9a-fA-F]{64})\s+(.+)$') {
        $expected[$matches[2].Trim()] = $matches[1].ToLower()
    }
}

foreach ($f in @($SchemaFile, $DataFile)) {
    $name = (Get-Item $f).Name
    $actual = (Get-FileHash -Path $f -Algorithm SHA256).Hash.ToLower()
    if (-not $expected.ContainsKey($name) -or $expected[$name] -ne $actual) {
        Write-Error "SAI MA SHA-256 cho $name! expected=$($expected[$name]) actual=$actual"
        exit 1
    }
    Write-Host "  [OK] $name ($((Get-Item $f).Length) bytes) sha256=$actual" -ForegroundColor Green
}

if (-not $Apply) {
    Write-Host ">> Dry-run PASS. Truyen them -Apply -TargetDbUrl '...' de phuc hoi vao DB dich." -ForegroundColor Yellow
    exit 0
}

if ([string]::IsNullOrWhiteSpace($TargetDbUrl)) {
    Write-Error "Can truyen -TargetDbUrl khi dung -Apply."
    exit 1
}

if (($TargetDbUrl -match "ekswvjbpqblssxcdwagi") -and (-not $AllowProductionRestore)) {
    Write-Error "CHAN AN TOAN: TargetDbUrl tro vao Production (ekswvjbpqblssxcdwagi). Chi cho phep khi truyen -AllowProductionRestore va da co phe duyet."
    exit 1
}

if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
    Write-Error "Khong tim thay lenh 'psql' trong PATH."
    exit 1
}

Write-Host ">> 1/2 Nap schema vao DB dich..." -ForegroundColor Cyan
& psql $TargetDbUrl -v ON_ERROR_STOP=1 -f $SchemaFile
if ($LASTEXITCODE -ne 0) { throw "Nap schema that bai (exit=$LASTEXITCODE)" }

Write-Host ">> 2/2 Nap du lieu (bat session_replication_role='replica' cho FK vong)..." -ForegroundColor Cyan
$wrapped = [System.IO.Path]::GetTempFileName()
try {
    @(
        "SET session_replication_role = 'replica';",
        (Get-Content -Raw -Encoding UTF8 $DataFile),
        "SET session_replication_role = 'origin';"
    ) | Set-Content -Path $wrapped -Encoding UTF8
    & psql $TargetDbUrl -v ON_ERROR_STOP=1 -f $wrapped
    if ($LASTEXITCODE -ne 0) { throw "Nap du lieu that bai (exit=$LASTEXITCODE)" }
} finally {
    if (Test-Path $wrapped) { Remove-Item $wrapped -Force -ErrorAction SilentlyContinue }
}

Write-Host ">> PHUC HOI THANH CONG ban sao luu $Timestamp." -ForegroundColor Green
exit 0
