$ErrorActionPreference = "Stop"

$Endpoint = if ($env:DYNAMODB_ENDPOINT) { $env:DYNAMODB_ENDPOINT } else { "http://localhost:8000" }
$Region = if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" }
$PickupsTable = if ($env:PICKUPS_TABLE) { $env:PICKUPS_TABLE } else { "blanket-run-pickups" }
$ShelterTable = if ($env:SHELTER_REQUESTS_TABLE) { $env:SHELTER_REQUESTS_TABLE } else { "blanket-run-shelter-requests" }

if (-not $env:AWS_ACCESS_KEY_ID) { $env:AWS_ACCESS_KEY_ID = "local" }
if (-not $env:AWS_SECRET_ACCESS_KEY) { $env:AWS_SECRET_ACCESS_KEY = "local" }
if (-not $env:AWS_DEFAULT_REGION) { $env:AWS_DEFAULT_REGION = $Region }

$NowIso = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

function Put-DynamoItem {
    param(
        [string]$TableName,
        [hashtable]$ItemObj
    )
    $json = $ItemObj | ConvertTo-Json -Depth 10 -Compress
    $tempFile = [System.IO.Path]::GetTempFileName()
    $prevErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        [System.IO.File]::WriteAllText($tempFile, $json)
        aws dynamodb put-item --table-name $TableName --item "file://$tempFile" --endpoint-url $Endpoint | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Failed to insert item into $TableName" }
    } finally {
        $ErrorActionPreference = $prevErrorActionPreference
        Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Seeding sample pickups into $PickupsTable..."

$pickups = @(
    @{
        pickupId    = @{ S = "pickup-001" }
        title       = @{ S = "Downtown Wool Blankets Bundle" }
        description = @{ S = "12 freshly laundered heavyweight wool blankets boxed for pickup." }
        location    = @{ S = "245 Pine St, Suite 100 (Lobby Desk)" }
        items       = @{ L = @(@{ S = "Wool Blankets" }, @{ S = "Fleece Throws" }) }
        quantity    = @{ N = "12" }
        status      = @{ S = "AVAILABLE" }
        createdAt   = @{ S = $NowIso }
        updatedAt   = @{ S = $NowIso }
    },
    @{
        pickupId    = @{ S = "pickup-002" }
        title       = @{ S = "Northside Winter Coats & Parkas" }
        description = @{ S = "Assorted adult medium-XL insulated winter coats and waterproof parkas." }
        location    = @{ S = "880 Elm Ave (Community Center Side Door)" }
        items       = @{ L = @(@{ S = "Winter Coats" }, @{ S = "Insulated Parkas" }) }
        quantity    = @{ N = "18" }
        status      = @{ S = "AVAILABLE" }
        createdAt   = @{ S = $NowIso }
        updatedAt   = @{ S = $NowIso }
    },
    @{
        pickupId    = @{ S = "pickup-003" }
        title       = @{ S = "Thermal Socks & Knit Beanies Pack" }
        description = @{ S = "New packaged merino wool socks, knit beanies, and thermal gloves." }
        location    = @{ S = "1420 Oak Blvd, Apt 2B (Porch Bin)" }
        items       = @{ L = @(@{ S = "Thermal Socks" }, @{ S = "Knit Beanies" }, @{ S = "Winter Gloves" }) }
        quantity    = @{ N = "40" }
        status      = @{ S = "AVAILABLE" }
        createdAt   = @{ S = $NowIso }
        updatedAt   = @{ S = $NowIso }
    },
    @{
        pickupId    = @{ S = "pickup-004" }
        title       = @{ S = "Zero-Degree Sleeping Bags & Mats" }
        description = @{ S = "6 cold-weather sleeping bags and foam sleeping pads from outdoor gear drive." }
        location    = @{ S = "510 Cedar Lane (Garage Dropoff)" }
        items       = @{ L = @(@{ S = "Sleeping Bags" }, @{ S = "Sleeping Mats" }) }
        quantity    = @{ N = "6" }
        status      = @{ S = "AVAILABLE" }
        createdAt   = @{ S = $NowIso }
        updatedAt   = @{ S = $NowIso }
    },
    @{
        pickupId    = @{ S = "pickup-005" }
        title       = @{ S = "Kids Winter Gear & Scarves" }
        description = @{ S = "Youth jackets, fleece scarves, and waterproof mittens sorted by size." }
        location    = @{ S = "315 Maple Court (Front Porch)" }
        items       = @{ L = @(@{ S = "Youth Jackets" }, @{ S = "Scarves" }, @{ S = "Mittens" }) }
        quantity    = @{ N = "22" }
        status      = @{ S = "AVAILABLE" }
        createdAt   = @{ S = $NowIso }
        updatedAt   = @{ S = $NowIso }
    }
)

foreach ($p in $pickups) {
    Put-DynamoItem -TableName $PickupsTable -ItemObj $p
}

Write-Host "Seeding sample shelter requests into $ShelterTable..."

$shelters = @(
    @{
        id          = @{ S = "sr-001" }
        shelterName = @{ S = "Harbor Lights Emergency Shelter" }
        itemNeeded  = @{ S = "Heavy Wool Blankets" }
        quantity    = @{ N = "35" }
        urgency     = @{ S = "HIGH" }
        status      = @{ S = "OPEN" }
        notes       = @{ S = "Temperatures dropping below freezing tonight." }
        createdAt   = @{ S = $NowIso }
        updatedAt   = @{ S = $NowIso }
    },
    @{
        id          = @{ S = "sr-002" }
        shelterName = @{ S = "St. Jude Warming Center" }
        itemNeeded  = @{ S = "Thermal Socks (Pairs)" }
        quantity    = @{ N = "80" }
        urgency     = @{ S = "MEDIUM" }
        status      = @{ S = "OPEN" }
        notes       = @{ S = "Adult sizes M-XL preferred." }
        createdAt   = @{ S = $NowIso }
        updatedAt   = @{ S = $NowIso }
    }
)

foreach ($s in $shelters) {
    Put-DynamoItem -TableName $ShelterTable -ItemObj $s
}

Write-Host "Seed complete: 5 pickups and 2 shelter requests added."
