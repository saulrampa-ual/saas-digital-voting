<#
.SYNOPSIS
  IMP-86 (D-67): creates or updates the role identity_app in an existing pg-main volume (development only).
.DESCRIPTION
  New volumes get the role from infra/postgres/main/01-create-service-databases.sh. For a volume created before
  IMP-86, run this once after adding IDENTITY_APP_DB_PASSWORD to infra/.env, with the infrastructure running:
    docker compose -f infra/compose.yaml --env-file infra/.env up -d
    .\scripts\dev\create-identity-app-role.ps1
  It is idempotent: it creates the role if missing (or sets its password), lets it connect to identity_db and gives it
  the same rights as migration V6 (read and change its tables, only insert and read admin_actions). It prints no
  password.
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $root
$envFile = Join-Path $root 'infra\.env'
$password = (Get-Content $envFile | Where-Object { $_ -match '^\s*IDENTITY_APP_DB_PASSWORD=' } | Select-Object -First 1) -replace '^\s*IDENTITY_APP_DB_PASSWORD=', ''
$password = $password.Trim()
if (-not $password) { throw 'Add IDENTITY_APP_DB_PASSWORD to infra/.env first (see infra/.env.example).' }

$compose = @('compose', '-f', 'infra/compose.yaml', '--env-file', 'infra/.env', 'exec', '-T', 'pg-main',
    'psql', '-v', 'ON_ERROR_STOP=1', '-q', '-U', 'postgres')

$roleSql = @'
SELECT format('CREATE ROLE identity_app LOGIN PASSWORD %L', :'pwd')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'identity_app') \gexec
ALTER ROLE identity_app LOGIN PASSWORD :'pwd';
GRANT CONNECT ON DATABASE identity_db TO identity_app;
'@
$roleSql | & docker @compose -d postgres -v "pwd=$password"
if ($LASTEXITCODE -ne 0) { throw 'Could not create the role identity_app' }

$grantSql = @'
GRANT USAGE ON SCHEMA public TO identity_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO identity_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO identity_app;
REVOKE UPDATE, DELETE, TRUNCATE ON admin_actions FROM identity_app;
REVOKE ALL ON flyway_schema_history FROM identity_app;
ALTER DEFAULT PRIVILEGES FOR ROLE identity IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO identity_app;
ALTER DEFAULT PRIVILEGES FOR ROLE identity IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO identity_app;
'@
$grantSql | & docker @compose -d identity_db
if ($LASTEXITCODE -ne 0) { throw 'Could not grant the rights of identity_app in identity_db' }
Write-Host 'identity_app ready in identity_db (only INSERT and SELECT on admin_actions).'
