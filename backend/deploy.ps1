# Build and deploy Tagvello to AWS. Run from backend\ (Docker Desktop must be running):
#     .\deploy.ps1
# Secrets come from the repo-root .env, so they never end up in git or samconfig.toml.

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$cfg = @{}
foreach ($line in Get-Content ..\.env) {
    if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*)$') { $cfg[$Matches[1]] = $Matches[2].Trim() }
}
foreach ($key in "DB_PASSWORD","KROGER_CLIENT_ID","KROGER_CLIENT_SECRET","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","COGNITO_DOMAIN_PREFIX","ALERT_EMAIL") {
    if (-not $cfg[$key]) { throw "$key is missing from .env" }
}

sam build
if ($LASTEXITCODE -ne 0) { throw "sam build failed" }

sam deploy --parameter-overrides `
    "DbPassword=$($cfg.DB_PASSWORD)" `
    "KrogerClientId=$($cfg.KROGER_CLIENT_ID)" `
    "KrogerClientSecret=$($cfg.KROGER_CLIENT_SECRET)" `
    "GoogleClientId=$($cfg.GOOGLE_CLIENT_ID)" `
    "GoogleClientSecret=$($cfg.GOOGLE_CLIENT_SECRET)" `
    "CognitoDomainPrefix=$($cfg.COGNITO_DOMAIN_PREFIX)" `
    "AlertEmail=$($cfg.ALERT_EMAIL)"
