# Build the website and publish it to S3 + CloudFront.
# Run from anywhere:  .\web\deploy-web.ps1   (the backend must already be deployed)

$ErrorActionPreference = "Stop"   # if an AWS command fails, stop instead of carrying on
Set-Location $PSScriptRoot        # run from this script's folder (web\), wherever you started

# 1. Build the site into dist\
npm run build
if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }   # npm isn't covered by "Stop", so check it by hand

# 2. Ask the stack for the bucket and distribution it created
$bucket = aws cloudformation describe-stack-resource --stack-name tagvello --logical-resource-id WebBucket --query StackResourceDetail.PhysicalResourceId --output text
$dist = aws cloudformation describe-stack-resource --stack-name tagvello --logical-resource-id WebDistribution --query StackResourceDetail.PhysicalResourceId --output text

# 3. Upload: hashed files cached for a year, index.html always rechecked
aws s3 sync dist "s3://$bucket" --delete --exclude index.html --cache-control "public,max-age=31536000,immutable"
aws s3 cp dist/index.html "s3://$bucket/index.html" --cache-control "no-cache"

# 4. Tell CloudFront to drop its old copies
aws cloudfront create-invalidation --distribution-id $dist --paths "/*" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "CloudFront invalidation failed" }

Write-Host "Published. Live in a minute or two: https://dcon3r5vx9tzi.cloudfront.net/"