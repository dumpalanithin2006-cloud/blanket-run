$ErrorActionPreference = "Stop"

$Endpoint = if ($env:DYNAMODB_ENDPOINT) { $env:DYNAMODB_ENDPOINT } else { "http://localhost:8000" }
$Region = if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" }
$PickupsTable = if ($env:PICKUPS_TABLE) { $env:PICKUPS_TABLE } else { "blanket-run-pickups" }
$ShelterTable = if ($env:SHELTER_REQUESTS_TABLE) { $env:SHELTER_REQUESTS_TABLE } else { "blanket-run-shelter-requests" }
$DonationsTable = if ($env:DONATIONS_TABLE) { $env:DONATIONS_TABLE } else { "blanket-run-donations" }
$BundlesTable = if ($env:BUNDLES_TABLE) { $env:BUNDLES_TABLE } else { "blanket-run-bundles" }
$AuditTable = if ($env:AUDIT_TABLE) { $env:AUDIT_TABLE } else { "blanket-run-audit" }
$IdempotencyTable = if ($env:IDEMPOTENCY_TABLE) { $env:IDEMPOTENCY_TABLE } else { "blanket-run-idempotency" }
$AuthChallengesTable = if ($env:AUTH_CHALLENGES_TABLE) { $env:AUTH_CHALLENGES_TABLE } else { "blanket-run-auth-challenges" }
$AuthSessionsTable = if ($env:AUTH_SESSIONS_TABLE) { $env:AUTH_SESSIONS_TABLE } else { "blanket-run-auth-sessions" }

if (-not $env:AWS_ACCESS_KEY_ID) { $env:AWS_ACCESS_KEY_ID = "local" }
if (-not $env:AWS_SECRET_ACCESS_KEY) { $env:AWS_SECRET_ACCESS_KEY = "local" }
if (-not $env:AWS_DEFAULT_REGION) { $env:AWS_DEFAULT_REGION = $Region }

function Ensure-Table {
    param(
        [string]$TableName,
        [string]$PkName
    )
    Write-Host "Creating table $TableName (PK: $PkName) at $Endpoint..."
    $prevErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $null = aws dynamodb describe-table --table-name $TableName --endpoint-url $Endpoint 2>$null
        $describeExitCode = $LASTEXITCODE
        if ($describeExitCode -eq 0) {
            Write-Host "  Table $TableName already exists, skipping."
        } else {
            aws dynamodb create-table `
                --table-name $TableName `
                --attribute-definitions "AttributeName=$PkName,AttributeType=S" `
                --key-schema "AttributeName=$PkName,KeyType=HASH" `
                --billing-mode PAY_PER_REQUEST `
                --endpoint-url $Endpoint | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "Failed to create table $TableName" }
            Write-Host "  Created $TableName."
        }
    } finally {
        $ErrorActionPreference = $prevErrorActionPreference
    }
}

Ensure-Table -TableName $PickupsTable -PkName "pickupId"
Ensure-Table -TableName $ShelterTable -PkName "id"
Ensure-Table -TableName $DonationsTable -PkName "donationId"
Ensure-Table -TableName $BundlesTable -PkName "bundleId"
Ensure-Table -TableName $AuditTable -PkName "id"
Ensure-Table -TableName $IdempotencyTable -PkName "token"
Ensure-Table -TableName $AuthChallengesTable -PkName "contactKey"
Ensure-Table -TableName $AuthSessionsTable -PkName "tokenHash"

Write-Host "All 8 local tables ready."
