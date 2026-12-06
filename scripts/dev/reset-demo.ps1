<#
.SYNOPSIS
  Deletes ALL local data and loads the clean UAL demo again (IMP-88, tutor meeting 04/12/2026). Development only.
.DESCRIPTION
  For the test with the tutor and the defence: no old censuses or processes («· 2», «PRUEBA», «Censo de prueba…»).
  1. Stops the services and the infrastructure and deletes the two PostgreSQL volumes (verivoto_pg-main-data, with
     Keycloak, identity, election and voter-access, and verivoto_pg-ballot-data, the ballot box). The translation
     models (lt-models) are kept, so LibreTranslate does not download them again.
  2. Starts the infrastructure again (fresh databases and realm imported from infra/keycloak/realm) and the services.
  3. Runs scripts/demo/seed-ual.mjs: organization UAL, its management accounts, the accounts «Tribunal 1–3» (ADMIN)
     and the three demo elections (past, open, future). About 15 minutes: it waits until the past one is tallied.
  Not touched: the code, infra/.env, docs/evaluation (the evidence already saved) and .local except demo-ual.md,
  which is written again. The data of earlier tests in the databases is lost for good.
  In remote mode, run .\scripts\dev\remote-demo.ps1 -Off first and remote-demo.ps1 again afterwards.
.PARAMETER DemoPassword
  Password of the demo management accounts, 12+ characters (or set $env:DEMO_PASSWORD).
.PARAMETER TribunalEmails
  Optional, up to three real addresses for «Tribunal 1–3», comma-separated (needed in remote mode).
.PARAMETER Force
  Does not ask for confirmation.
.EXAMPLE
  .\scripts\dev\reset-demo.ps1 -DemoPassword '<12+ characters>'
  .\scripts\dev\reset-demo.ps1 -TribunalEmails 'a@ual.es,b@ual.es,c@ual.es'
#>
param([string]$DemoPassword = $env:DEMO_PASSWORD, [string]$TribunalEmails = '', [switch]$Force)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $root
$compose = @('compose', '-f', 'infra/compose.yaml', '--env-file', 'infra/.env')

if (-not $DemoPassword -or $DemoPassword.Length -lt 12) { throw 'DemoPassword (or $env:DEMO_PASSWORD) with 12+ characters is required' }
if (Get-Process ngrok -ErrorAction SilentlyContinue) { throw 'Remote mode is on. Run .\scripts\dev\remote-demo.ps1 -Off first.' }
if (-not $Force) {
    Write-Warning 'This deletes every local census, process, vote, account and email of VeriVoto (both databases).'
    if ((Read-Host 'Type BORRAR to go on') -cne 'BORRAR') { Write-Host 'Nothing done.'; return }
}

# ---------- 1. stop and delete the databases ----------
& (Join-Path $PSScriptRoot 'stop-services.ps1')
docker @compose down
if ($LASTEXITCODE -ne 0) { throw 'docker compose down failed' }
foreach ($volume in 'verivoto_pg-main-data', 'verivoto_pg-ballot-data') {
    docker volume inspect $volume *> $null
    if ($LASTEXITCODE -eq 0) {
        docker volume rm $volume | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Could not delete $volume (is a container still using it?)" }
        Write-Host "Deleted volume $volume"
    }
}

# ---------- 2. fresh infrastructure and services ----------
docker @compose up -d --wait pg-main pg-ballot keycloak mailpit
if ($LASTEXITCODE -ne 0) { throw 'The infrastructure did not become healthy; see: docker compose -f infra/compose.yaml ps' }
docker @compose up -d libretranslate | Out-Null
& (Join-Path $PSScriptRoot 'start-services.ps1')

# ---------- 3. clean demo ----------
$previous = @{ DEMO_PASSWORD = $env:DEMO_PASSWORD; TRIBUNAL_EMAILS = $env:TRIBUNAL_EMAILS }
try {
    $env:DEMO_PASSWORD = $DemoPassword
    $env:TRIBUNAL_EMAILS = $TribunalEmails
    node scripts/demo/seed-ual.mjs
    if ($LASTEXITCODE -ne 0) { throw 'seed-ual.mjs failed; the databases are clean, run it again: node scripts/demo/seed-ual.mjs' }
} finally {
    $env:DEMO_PASSWORD = $previous.DEMO_PASSWORD
    $env:TRIBUNAL_EMAILS = $previous.TRIBUNAL_EMAILS
}

Write-Host ''
Write-Host 'DEMO RESET: clean UAL demo loaded. Accounts and links in .local/demo-ual.md (do not share it).'
Write-Host 'Console: http://localhost:4200/admin (cd frontend; npm start if it is not running).'
