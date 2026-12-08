<#
.SYNOPSIS
  Remote demo mode: the local stack through one ngrok HTTPS tunnel, with real emails (tutor meeting 04/12/2026).
.DESCRIPTION
  For the live test with the tutor and the demo of the defence. Development machine only.
  Before: infrastructure up (docker compose ... up -d), services started (start-services.ps1) and the console working
  on http://localhost:4200 (cd frontend; npm start). Once: `ngrok config add-authtoken <token>` and, in infra/.env,
  NGROK_DOMAIN and REMOTE_SMTP_* (see infra/.env.example and docs/evaluation/demo-remota.md).
  What it does:
    1. Starts ngrok on port 4200 (minimized window, log in .local/logs/ngrok.log) and reads the public https URL.
    2. Keycloak (scripts/demo/remote-demo.mjs on): realm issuer = tunnel URL, tunnel allowed in verivoto-admin and,
       with REMOTE_SMTP_HOST, login codes sent through that SMTP.
    3. Restarts the services with the tunnel as issuer, the tunnel as base URL of the personal links and, with
       REMOTE_SMTP_HOST, the voter emails sent through that SMTP.
  Only port 4200 is published: the Angular dev server forwards /api, /realms/verivoto and /resources (proxy.conf.json).
  Keycloak /admin, the realm master, Mailpit and the services stay on localhost.
.PARAMETER Off
  Closes the tunnel and goes back to local mode (Keycloak and services as before, emails to Mailpit).
.EXAMPLE
  .\scripts\dev\remote-demo.ps1
  .\scripts\dev\remote-demo.ps1 -Off
#>
param([switch]$Off)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $root
$logs = Join-Path $root '.local\logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$dotenv = @{}
Get-Content (Join-Path $root 'infra\.env') | Where-Object { $_ -match '^\s*[A-Za-z_][A-Za-z0-9_]*=' } | ForEach-Object {
    $name, $value = $_ -split '=', 2
    $dotenv[$name.Trim()] = $value.Trim()
}

function Restart-Services {
    & (Join-Path $PSScriptRoot 'stop-services.ps1')
    & (Join-Path $PSScriptRoot 'start-services.ps1')
}

if ($Off) {
    Get-Process ngrok -ErrorAction SilentlyContinue | Stop-Process -Force
    node scripts/demo/remote-demo.mjs off
    if ($LASTEXITCODE -ne 0) { throw 'remote-demo.mjs off failed' }
    Restart-Services
    Write-Host 'REMOTE OFF: back to http://localhost:4200 (emails to Mailpit)'
    return
}

# ---------- checks ----------
$ngrok = (Get-Command ngrok -ErrorAction SilentlyContinue).Source
if (-not $ngrok) {
    $ngrok = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter ngrok.exe -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $ngrok) { throw 'ngrok not found. Install it once: winget install --id Ngrok.Ngrok; then: ngrok config add-authtoken <token>' }
try { Invoke-WebRequest -Uri 'http://localhost:4200' -UseBasicParsing -TimeoutSec 5 | Out-Null }
catch { throw 'The console does not answer on http://localhost:4200. Start it first: cd frontend; npm start' }
if (Get-Process ngrok -ErrorAction SilentlyContinue) { throw 'ngrok is already running. Close it or run this script with -Off first.' }
$realMail = [bool]$dotenv['REMOTE_SMTP_HOST']
if (-not $realMail) { Write-Warning 'REMOTE_SMTP_HOST is empty in infra/.env: emails will keep going to Mailpit (only you can read them).' }

# ---------- 1. tunnel ----------
# --host-header=rewrite: the dev server sees «localhost:4200» (it rejects unknown hosts); the browser keeps the tunnel URL
$arguments = @('http', '4200', '--host-header=rewrite', '--log', (Join-Path $logs 'ngrok.log'))
if ($dotenv['NGROK_DOMAIN']) { $arguments += "--url=https://$($dotenv['NGROK_DOMAIN'])" }
Start-Process -FilePath $ngrok -ArgumentList $arguments -WindowStyle Minimized | Out-Null
$public = $null
for ($i = 0; $i -lt 30 -and -not $public; $i++) {
    Start-Sleep -Seconds 1
    try {
        $public = (Invoke-RestMethod -Uri 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 2).tunnels |
            Where-Object { $_.public_url -like 'https://*' } | Select-Object -First 1 -ExpandProperty public_url
    } catch { }
}
if (-not $public) { throw "ngrok did not open the tunnel in 30 s; see $logs\ngrok.log" }
Write-Host "Tunnel: $public"

# ---------- 2. Keycloak ----------
node scripts/demo/remote-demo.mjs on $public
if ($LASTEXITCODE -ne 0) { throw 'remote-demo.mjs on failed' }

# ---------- 3. services ----------
$vars = [ordered]@{
    IDENTITY_OIDC_ISSUER_URI     = "$public/realms/verivoto"
    ELECTION_OIDC_ISSUER_URI     = "$public/realms/verivoto"
    VOTER_ACCESS_OIDC_ISSUER_URI = "$public/realms/verivoto"
    BALLOT_BOX_OIDC_ISSUER_URI   = "$public/realms/verivoto"
    # The keys are still read locally: starting does not depend on the tunnel
    SPRING_SECURITY_OAUTH2_RESOURCESERVER_JWT_JWK_SET_URI = 'http://localhost:8080/realms/verivoto/protocol/openid-connect/certs'
    VOTER_ACCESS_PUBLIC_BASE_URL = $public
}
if ($realMail) {
    $vars['VOTER_ACCESS_SMTP_HOST'] = $dotenv['REMOTE_SMTP_HOST']
    $vars['VOTER_ACCESS_SMTP_PORT'] = $dotenv['REMOTE_SMTP_PORT']
    $vars['VOTER_ACCESS_SMTP_USERNAME'] = $dotenv['REMOTE_SMTP_USERNAME']
    $vars['VOTER_ACCESS_SMTP_PASSWORD'] = $dotenv['REMOTE_SMTP_PASSWORD']
    $vars['VOTER_ACCESS_SMTP_AUTH'] = 'true'
    $vars['VOTER_ACCESS_SMTP_STARTTLS'] = 'true'
    $vars['VOTER_ACCESS_MAIL_FROM'] = $dotenv['REMOTE_MAIL_FROM']
}
$previous = @{}
foreach ($n in $vars.Keys) { $previous[$n] = [Environment]::GetEnvironmentVariable($n, 'Process') }
try {
    foreach ($n in $vars.Keys) { [Environment]::SetEnvironmentVariable($n, $vars[$n], 'Process') }
    Restart-Services
} finally {
    foreach ($n in $vars.Keys) { [Environment]::SetEnvironmentVariable($n, $previous[$n], 'Process') }
}

Write-Host ''
Write-Host "REMOTE ON: console $public/admin · personal links $public/votar/..."
Write-Host "Emails: $(if ($realMail) { "real ($($dotenv['REMOTE_SMTP_HOST']))" } else { 'Mailpit (local only)' })"
Write-Host 'Do not close the minimized ngrok window: it is the tunnel. Undo with: .\scripts\dev\remote-demo.ps1 -Off'
