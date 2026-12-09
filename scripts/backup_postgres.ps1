$ErrorActionPreference = "Stop"

# PostgreSQL backup is written inside the container first, then copied as a binary file.
# This avoids Windows PowerShell text-redirection corruption of custom-format dumps.
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupName = "hamzeh_$timestamp.dump"
$backupDir = Join-Path (Get-Location) "backups"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

Write-Host "Checking database container..."
docker compose exec -T db pg_isready -U hamzeh_user -d hamzeh_db
if ($LASTEXITCODE -ne 0) { throw "Database is not ready; backup was not created." }

docker compose exec -T db pg_dump -U hamzeh_user -d hamzeh_db -Fc -f "/tmp/$backupName"
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed." }

docker compose cp "db:/tmp/$backupName" (Join-Path $backupDir $backupName)
if ($LASTEXITCODE -ne 0) { throw "Could not copy the backup out of the database container." }

docker compose exec -T db rm -f "/tmp/$backupName"
Write-Host "Backup created: $(Join-Path $backupDir $backupName)"
Write-Warning "This file contains confidential client data. Keep it private and do not upload it to chats or public storage."
