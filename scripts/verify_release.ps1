$ErrorActionPreference = "Stop"

Write-Host "[1/4] Django system check"
docker compose exec -T web python manage.py check
if ($LASTEXITCODE -ne 0) { throw "Django system check failed." }

Write-Host "[2/4] Migration consistency check"
docker compose exec -T web python manage.py makemigrations --check --dry-run
if ($LASTEXITCODE -ne 0) { throw "Migration consistency check failed." }

Write-Host "[3/4] Automated test suite"
docker compose exec -T web python manage.py test
if ($LASTEXITCODE -ne 0) { throw "Automated tests failed." }

Write-Host "[4/4] Deployment configuration check (expected warnings may appear on local HTTP)"
docker compose exec -T web python manage.py check --deploy
if ($LASTEXITCODE -ne 0) { throw "Deployment check failed." }

Write-Host "Verification commands completed. Review any deployment warnings before public release."
