# Build and deploy Tagvello to AWS. Run from backend\ (Docker Desktop must be running):
#     .\deploy.ps1
# Secrets come from the repo-root .env, so they never end up in git or samconfig.toml.

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$cfg = @{}
foreach ($line in Get-Content ..\.env) {
    if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*)$') { $cfg[$Matches[1]] = $Matches[2].Trim() }
}
foreach ($key in "DB_PASSWORD","KROGER_CLIENT_ID","KROGER_CLIENT_SECRET","WALMART_CONSUMER_ID","WALMART_PRIVATE_KEY_PATH","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","COGNITO_DOMAIN_PREFIX","ALERT_EMAIL") {
    if (-not $cfg[$key]) { throw "$key is missing from .env" }
}

# The Walmart private key is a multi-line .pem file, which can't be one line of .env or a
# CloudFormation parameter as-is. Send it base64-encoded; app/walmart.py decodes it in Lambda.
if (-not (Test-Path $cfg.WALMART_PRIVATE_KEY_PATH)) { throw "WALMART_PRIVATE_KEY_PATH doesn't point at a file" }
$walmartKeyB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($cfg.WALMART_PRIVATE_KEY_PATH))
$walmartKeyVersion = if ($cfg.WALMART_KEY_VERSION) { $cfg.WALMART_KEY_VERSION } else { "1" }

sam build
if ($LASTEXITCODE -ne 0) { throw "sam build failed" }

sam deploy --parameter-overrides `
    "DbPassword=$($cfg.DB_PASSWORD)" `
    "KrogerClientId=$($cfg.KROGER_CLIENT_ID)" `
    "KrogerClientSecret=$($cfg.KROGER_CLIENT_SECRET)" `
    "WalmartConsumerId=$($cfg.WALMART_CONSUMER_ID)" `
    "WalmartKeyVersion=$walmartKeyVersion" `
    "WalmartPrivateKeyB64=$walmartKeyB64" `
    "GoogleClientId=$($cfg.GOOGLE_CLIENT_ID)" `
    "GoogleClientSecret=$($cfg.GOOGLE_CLIENT_SECRET)" `
    "CognitoDomainPrefix=$($cfg.COGNITO_DOMAIN_PREFIX)" `
    "AlertEmail=$($cfg.ALERT_EMAIL)"
