<#
.SYNOPSIS
    KLUP backend'i Oracle Cloud Always Free VM'ye deploy eder (Windows PC'den).
.DESCRIPTION
    Yerel ortam değişkenlerinden /tmp/klup.env üretir, scp ile VM'ye kopyalar,
    ardından VM üzerinde setup.sh'yi ssh ile çalıştırır. Sır (secret) bu dosyaya
    ASLA yazılmaz — sadece $env:KLUP_* değişkenlerinden okunur.
    Gerekli: KLUP_VM_IP, KLUP_SSH_KEY, KLUP_DATABASE_URL, KLUP_SECRET_KEY
    Opsiyonel: KLUP_CORS_ORIGINS, KLUP_ADMIN_USER/EMAIL/PASS/FULL_NAME,
               KLUP_SSH_USER (varsayılan ubuntu), KLUP_REPO_URL, KLUP_BRANCH
.EXAMPLE
    $env:KLUP_VM_IP="123.45.67.89"; $env:KLUP_SSH_KEY="C:\keys\oracle.pem"
    $env:KLUP_DATABASE_URL="postgresql+psycopg://...neon.tech/db?sslmode=require"
    $env:KLUP_SECRET_KEY="uzun-rastgele-deger"
    .\deploy.ps1
#>
param(
    [string]$VmIp    = $env:KLUP_VM_IP,
    [string]$SshKey  = $env:KLUP_SSH_KEY,
    [string]$SshUser = $(if ($env:KLUP_SSH_USER) { $env:KLUP_SSH_USER } else { "ubuntu" }),
    [string]$RepoUrl = $(if ($env:KLUP_REPO_URL) { $env:KLUP_REPO_URL } else { "https://github.com/swaxforce/czalsoftware.git" }),
    [string]$Branch  = $(if ($env:KLUP_BRANCH) { $env:KLUP_BRANCH } else { "main" })
)
$ErrorActionPreference = "Stop"

if (-not $VmIp)    { Write-Host "HATA: VM IP yok. -VmIp ver ya da KLUP_VM_IP tanımla."; exit 1 }
if (-not $SshKey)  { Write-Host "HATA: SSH anahtarı yok. -SshKey ver ya da KLUP_SSH_KEY tanımla."; exit 1 }
if (-not (Test-Path $SshKey)) { Write-Host "HATA: SSH anahtarı bulunamadı: $SshKey"; exit 1 }
if (-not $env:KLUP_DATABASE_URL) { Write-Host "HATA: KLUP_DATABASE_URL yok (Neon connection string)."; exit 1 }
if (-not $env:KLUP_SECRET_KEY)   { Write-Host "HATA: KLUP_SECRET_KEY yok."; exit 1 }

# 1) Geçici .env üret (--env-file ile docker'a verilecek; quoting sorunu olmaz)
$tmpEnv = Join-Path $env:TEMP "klup.env"
$lines = @(
    "DATABASE_URL=$($env:KLUP_DATABASE_URL)",
    "SECRET_KEY=$($env:KLUP_SECRET_KEY)"
)
if ($env:KLUP_CORS_ORIGINS)       { $lines += "CORS_ORIGINS=$($env:KLUP_CORS_ORIGINS)" }
if ($env:KLUP_ADMIN_USER)         { $lines += "BOOTSTRAP_ADMIN_USERNAME=$($env:KLUP_ADMIN_USER)" }
if ($env:KLUP_ADMIN_EMAIL)        { $lines += "BOOTSTRAP_ADMIN_EMAIL=$($env:KLUP_ADMIN_EMAIL)" }
if ($env:KLUP_ADMIN_PASS)         { $lines += "BOOTSTRAP_ADMIN_PASSWORD=$($env:KLUP_ADMIN_PASS)" }
if ($env:KLUP_ADMIN_FULL_NAME)    { $lines += "BOOTSTRAP_ADMIN_FULL_NAME=$($env:KLUP_ADMIN_FULL_NAME)" }
$lines | Set-Content -Path $tmpEnv -Encoding utf8
Write-Host ">>> .env hazırlandı ($($lines.Count) satır)."

# 2) Dosyaları VM'ye kopyala
$setupSrc = Join-Path $PSScriptRoot "setup.sh"
if (-not (Test-Path $setupSrc)) { Write-Host "HATA: setup.sh bulunamadı: $setupSrc"; exit 1 }
Write-Host ">>> Dosyalar VM'ye kopyalanıyor ($SshUser@$VmIp)..."
scp -i $SshKey $tmpEnv "${SshUser}@${VmIp}:/tmp/klup.env"
if ($LASTEXITCODE -ne 0) { Write-Host "HATA: .env kopyalanamadı."; exit 1 }
scp -i $SshKey $setupSrc "${SshUser}@${VmIp}:/tmp/klup-setup.sh"
if ($LASTEXITCODE -ne 0) { Write-Host "HATA: setup.sh kopyalanamadı."; exit 1 }

# 3) Uzak kurulumu çalıştır
Write-Host ">>> VM üzerinde kurulum başlatılıyor..."
ssh -i $SshKey "${SshUser}@${VmIp}" "bash /tmp/klup-setup.sh /tmp/klup.env $RepoUrl $Branch"
if ($LASTEXITCODE -ne 0) { Write-Host "HATA: uzak kurulum başarısız (yukarıdaki loga bak)."; exit 1 }

Remove-Item $tmpEnv -Force -ErrorAction SilentlyContinue
Write-Host ">>> Deploy tamamlandı. Test: http://${VmIp}:8000/health" -ForegroundColor Green

