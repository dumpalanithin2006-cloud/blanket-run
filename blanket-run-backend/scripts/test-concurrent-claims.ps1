param(
    [string]$BaseUrl = "http://127.0.0.1:3000",
    [string]$PickupId = "pickup-001"
)

$ErrorActionPreference = "Stop"
Write-Host "Firing 20 concurrent POST $BaseUrl/claim requests for pickupId=$PickupId..."

$jobs = 1..20 | ForEach-Object {
    $i = $_
    Start-Job -ScriptBlock {
        param($url, $pidValue, $volIndex)
        $body = (@{ pickupId = $pidValue; volunteerName = "ConcurrentVol-$volIndex" } | ConvertTo-Json -Compress)
        try {
            $resp = Invoke-WebRequest -Uri "$url/claim" -Method Post -ContentType "application/json" -Body $body -UseBasicParsing
            [PSCustomObject]@{ Volunteer = $volIndex; StatusCode = [int]$resp.StatusCode; Body = $resp.Content }
        } catch {
            $webResp = $_.Exception.Response
            $statusCode = if ($webResp) { [int]$webResp.StatusCode } else { 0 }
            $respBody = ""
            if ($webResp) {
                $reader = New-Object System.IO.StreamReader($webResp.GetResponseStream())
                $respBody = $reader.ReadToEnd()
            }
            [PSCustomObject]@{ Volunteer = $volIndex; StatusCode = $statusCode; Body = $respBody }
        }
    } -ArgumentList $BaseUrl, $PickupId, $i
}

$results = $jobs | Wait-Job | Receive-Job
$jobs | Remove-Job

$winners = @($results | Where-Object { $_.StatusCode -eq 200 })
$conflicts = @($results | Where-Object { $_.StatusCode -eq 409 })
$others = @($results | Where-Object { $_.StatusCode -notin @(200, 409) })

foreach ($w in $winners) {
    Write-Host "Winner (Volunteer $($w.Volunteer)): $($w.Body)"
}
foreach ($o in $others) {
    Write-Host "Unexpected ($($o.StatusCode)) for Volunteer $($o.Volunteer): $($o.Body)"
}

Write-Host "Summary: 200=$($winners.Count), 409=$($conflicts.Count), other=$($others.Count)"
if ($winners.Count -ne 1 -or $conflicts.Count -ne 19) {
    throw "FAILED: Expected 1 success (200) and 19 conflicts (409)."
}
Write-Host "PASSED: Exactly 1 volunteer claimed the pickup; 19 received 409."
