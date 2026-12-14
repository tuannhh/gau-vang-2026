# Triển khai Gấu Vàng 2026 lên Cloud Run (project prapplication-479309, vùng asia-southeast1).
#
# Hạ tầng đã tạo sẵn (một lần, xem memory-bank/07-deployment.md):
#   - Cloud SQL MySQL 8.4 "gau-vang-mysql" (db-f1-micro), database + user "gauvang"
#   - Bucket ảnh công khai gs://gau-vang-media-prapplication-479309
#   - Artifact Registry "gau-vang"; service account gau-vang-api (BE) và gau-vang-web (FE, chỉ đọc 1 secret)
#   - Secret Manager: gau-vang-db-password, -jwt-secret, -admin-email, -admin-password, -google-api-key, -internal-token
#
# Cách dùng:  .\scripts\deploy-cloudrun.ps1 -Tag v3            (build + deploy cả BE và FE)
#             .\scripts\deploy-cloudrun.ps1 -Tag v3 -Seed      (thêm: chạy job seed dữ liệu mẫu, idempotent)
#             .\scripts\deploy-cloudrun.ps1 -Tag v2 -SkipBuild (deploy image đã build)
param(
  [Parameter(Mandatory)] [string] $Tag,
  [switch] $SkipBuild,
  [switch] $Seed
)
$ErrorActionPreference = 'Stop'
$P = 'prapplication-479309'; $R = 'asia-southeast1'
$Root = Split-Path $PSScriptRoot -Parent
$Img = "$R-docker.pkg.dev/$P/gau-vang"
$SqlConn = "${P}:${R}:gau-vang-mysql"
$Bucket = 'gau-vang-media-prapplication-479309'
$ApiUrl = 'https://gau-vang-api-ksesady2lq-as.a.run.app'
$WebUrl = 'https://gau-vang-web-ksesady2lq-as.a.run.app'
$WebUrl2 = 'https://gau-vang-web-784559735000.asia-southeast1.run.app'

# gcloud in tiến trình ra stderr; PowerShell 5.1 coi đó là lỗi nếu ErrorActionPreference=Stop, nên chỉ xét mã thoát
function Invoke-Gcloud {
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { gcloud @args --project $P --quiet 2>&1 | ForEach-Object { "$_" } } finally { $ErrorActionPreference = $old }
  if ($LASTEXITCODE) { throw "gcloud lỗi (mã $LASTEXITCODE): $($args[0..2] -join ' ')" }
}

if (-not $SkipBuild) {
  Invoke-Gcloud builds submit "$Root\backend" --region $R --tag "$Img/api:$Tag"
  Invoke-Gcloud builds submit "$Root\frontend" --region $R --tag "$Img/web:$Tag"
}

$beEnv = @(
  'NODE_ENV=production', "DB_SOCKET_PATH=/cloudsql/$SqlConn", 'DB_USER=gauvang', 'DB_NAME=gauvang', 'DB_POOL_SIZE=5',
  'STORAGE_DRIVER=gcs', "GCS_BUCKET=$Bucket", "PUBLIC_BASE_URL=$ApiUrl", "CORS_ORIGINS=$WebUrl,$WebUrl2"
) -join '@'   # dùng @ làm dấu phân cách vì CORS_ORIGINS chứa dấu phẩy (cú pháp ^@^ của gcloud)
$beEnv = "^@^$beEnv"
$beSecrets = @(
  'DB_PASSWORD=gau-vang-db-password:latest', 'JWT_SECRET=gau-vang-jwt-secret:latest',
  'ADMIN_EMAIL=gau-vang-admin-email:latest', 'ADMIN_PASSWORD=gau-vang-admin-password:latest',
  'GOOGLE_API_KEY=gau-vang-google-api-key:latest', 'INTERNAL_API_TOKEN=gau-vang-internal-token:latest'
) -join ','

# Backend: lúc khởi động tự chạy migration (có khoá GET_LOCK). Giới hạn 3 instance để không vượt số kết nối của db-f1-micro.
Invoke-Gcloud run deploy gau-vang-api --region $R --image "$Img/api:$Tag" `
  --service-account "gau-vang-api@$P.iam.gserviceaccount.com" --add-cloudsql-instances $SqlConn `
  --set-env-vars $beEnv --set-secrets $beSecrets `
  --cpu 1 --memory 512Mi --min-instances 0 --max-instances 3 --concurrency 80 --timeout 120 --allow-unauthenticated

if ($Seed) {
  $jobArgs = @('--region', $R, '--image', "$Img/api:$Tag", '--service-account', "gau-vang-api@$P.iam.gserviceaccount.com",
    '--set-cloudsql-instances', $SqlConn, '--set-env-vars', $beEnv, '--set-secrets', $beSecrets,
    '--command', 'node', '--args', 'scripts/seed.js', '--memory', '1Gi', '--task-timeout', '900', '--max-retries', '0')
  $ErrorActionPreference = 'Continue'
  gcloud run jobs describe gau-vang-seed --region $R --project $P --format='value(name)' 2>&1 | Out-Null
  $exists = -not $LASTEXITCODE; $ErrorActionPreference = 'Stop'
  if (-not $exists) { Invoke-Gcloud run jobs create gau-vang-seed @jobArgs } else { Invoke-Gcloud run jobs update gau-vang-seed @jobArgs }
  Invoke-Gcloud run jobs execute gau-vang-seed --region $R --wait
}

# Frontend: chỉ cần URL nội bộ của BE và mã nội bộ.
Invoke-Gcloud run deploy gau-vang-web --region $R --image "$Img/web:$Tag" `
  --service-account "gau-vang-web@$P.iam.gserviceaccount.com" `
  --set-env-vars "API_INTERNAL_URL=$ApiUrl,SITE_URL=$WebUrl" --set-secrets 'INTERNAL_API_TOKEN=gau-vang-internal-token:latest' `
  --port 3000 --cpu 1 --memory 512Mi --min-instances 0 --max-instances 10 --concurrency 80 --allow-unauthenticated

"Website: $WebUrl"
"CMS:     $ApiUrl/admin"
