<#
.SYNOPSIS
    Creates the demo hosts and their listings from listings.json (100 hosts, 500 listings) on a bookadeal
    site, through the same API the "List your property" pages use. Listings go live as soon as they're created.

.DESCRIPTION
    - Each host is registered as a host account (or signed in, if it already exists).
    - Each listing is created by its own host, exactly like the "Add listing" form, with its map pin and room types.
    - Listings a host already has (same name) are not created again. If their map pin or room types differ from
      listings.json, only those are updated; anything else the host changed stays.

    You type the passwords when asked; they are never written to disk or the console.
    Safe to run again.

.EXAMPLE
    .\Create-DemoListings.ps1
    Runs against https://bookadeal.onrender.com and asks for a password for the demo hosts.

.EXAMPLE
    .\Create-DemoListings.ps1 -BaseUrl http://localhost:5080

.EXAMPLE
    .\Create-DemoListings.ps1 -UpdateOnly
    Only brings the demo listings already on the site up to date: map pins, room types and their prices.
    Asks for the admin password only.
#>
[CmdletBinding()]
param(
    [string]$BaseUrl = "https://bookadeal.onrender.com",
    # Defaults to listings.json next to this script.
    [string]$DataFile,
    [string]$AdminEmail = "admin@bookadeal.test",
    # Leave these out to be asked for them.
    [SecureString]$HostPassword,
    [SecureString]$AdminPassword,
    # Only update the map pins and room types of demo listings already on the site, as admin.
    [switch]$UpdateOnly
)

$ErrorActionPreference = "Stop"
$BaseUrl = $BaseUrl.TrimEnd("/")
# $PSScriptRoot can be empty in parameter defaults on Windows PowerShell 5.1 (powershell -File), so resolve it here.
if (-not $DataFile) { $DataFile = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "listings.json" }

# Photos: free Unsplash stock shots chosen per listing by generate-listings.mjs, used until hosts upload their own.
$unsplash = "https://images.unsplash.com/photo-{0}?auto=format&fit=crop&w=1400&q=80"

$details = @{
    Hotel      = "Rooms come with fresh linen daily, blackout curtains and rain showers. The front desk is open 24 hours and can arrange transfers, tours and restaurant bookings."
    Apartment  = "Self check-in with a keypad, a fully equipped kitchen and fast WiFi make it easy to settle in. Shops, cafés and buses are a few minutes' walk away."
    Villa      = "The whole place is yours: outdoor space, a kitchen built for long dinners and plenty of room for families or friends. Cleaning on request."
    GuestHouse = "Your hosts live on site and are happy to share their favourite places nearby. Breakfast uses produce from local farms."
    Hostel     = "Dorms and private rooms, a locker for every bed, a shared kitchen and plenty of fellow travellers to swap tips with."
    Resort     = "On-site dining, daily housekeeping and staff who can arrange excursions across the region."
}

function ConvertTo-PlainText([SecureString]$secure) {
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

# One API call. Bodies go out as UTF-8 bytes so names like "Dhërmi" survive Windows PowerShell 5.1.
function Invoke-Api([string]$Method, [string]$Path, $Body = $null, [string]$Token = $null, [int]$TimeoutSec = 60) {
    $request = @{ Method = $Method; Uri = "$BaseUrl$Path"; TimeoutSec = $TimeoutSec; Headers = @{ Accept = "application/json" } }
    if ($Token) { $request.Headers.Authorization = "Bearer $Token" }
    if ($null -ne $Body) {
        $request.ContentType = "application/json; charset=utf-8"
        $request.Body = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 6 -Compress))
    }
    try {
        Invoke-RestMethod @request
    } catch {
        $status = 0
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
        $message = $_.Exception.Message
        $text = $null
        if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $text = $_.ErrorDetails.Message }
        elseif ($_.Exception.Response) {
            try { $text = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } catch { }
        }
        if ($text) {
            try { $message = ($text | ConvertFrom-Json).error } catch { $message = $text }
        }
        $err = [Exception]::new("$Method $Path failed ($status): $message")
        $err.Data["Status"] = $status
        throw $err
    }
}

# Listings that couldn't be created or updated. One failure doesn't stop the rest; they're listed at the end.
$failures = New-Object System.Collections.Generic.List[string]
function Write-Failures {
    if ($failures.Count -eq 0) { return }
    Write-Host "$($failures.Count) listing(s) failed:" -ForegroundColor Yellow
    $failures | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
}

function Get-AdminToken {
    if (-not $AdminPassword) { $script:AdminPassword = Read-Host "Admin password for $AdminEmail (paste with right-click or Ctrl+V)" -AsSecureString }
    $admin = Invoke-Api POST "/api/auth/login" @{ email = $AdminEmail; password = (ConvertTo-PlainText $AdminPassword) }
    if ($admin.user.role -ne "Admin") { throw "$AdminEmail is not an admin account." }
    $admin.token
}

function Get-Price($value) { if ($null -ne $value) { [decimal]$value } else { $null } }

# The listing's room types from listings.json, shaped for the API. A room type already on the site with the
# same name keeps its id (and so its bookings and calendar); the rest are new.
function Get-RoomTypes($l, $onSite) {
    @(@($l.rooms) | ForEach-Object {
        $r = $_
        $same = @($onSite) | Where-Object { $_.name -eq $r.name } | Select-Object -First 1
        @{
            id = if ($same) { [int]$same.id } else { $null }
            name = $r.name; description = $r.description
            units = [int]$r.units; maxGuests = [int]$r.guests; bedrooms = [int]$r.bedrooms
            basePricePerNight = [decimal]$r.price; weekendPricePerNight = (Get-Price $r.weekend)
        }
    })
}

# True when the listing on the site lacks the pin or the room types listings.json has for it.
function Test-Outdated($p, $l) {
    if ($null -eq $p.latitude -or $null -eq $p.longitude) { return $true }
    if ([Math]::Abs([double]$p.latitude - [double]$l.lat) -gt 1e-6 -or [Math]::Abs([double]$p.longitude - [double]$l.lng) -gt 1e-6) { return $true }
    $want = @($l.rooms); $have = @($p.roomTypes)
    if ($want.Count -ne $have.Count) { return $true }
    for ($k = 0; $k -lt $want.Count; $k++) {
        $w = $want[$k]; $h = $have[$k]
        if ($w.name -ne $h.name -or [int]$w.units -ne [int]$h.units -or [int]$w.guests -ne [int]$h.maxGuests -or
            [int]$w.bedrooms -ne [int]$h.bedrooms -or [decimal]$w.price -ne [decimal]$h.basePricePerNight -or
            (Get-Price $w.weekend) -ne (Get-Price $h.weekendPricePerNight) -or "$($w.description)" -ne "$($h.description)") { return $true }
    }
    return $false
}

# Sends the listing back as it is on the site, with the pin and room types from listings.json.
function Set-PinAndRooms($p, $l, [string]$Token) {
    $body = @{
        name = $p.name; type = $p.type; description = $p.description; city = $p.city; area = $p.area; address = $p.address
        distanceFromCenterKm = [double]$p.distanceFromCenterKm; stars = [int]$p.stars
        autoAcceptDiscountPercent = [decimal]$p.autoAcceptDiscountPercent; manualApprovalDiscountPercent = [decimal]$p.manualApprovalDiscountPercent
        photos = @($p.photos); facilities = @($p.facilities); tags = @($p.tags)
        latitude = [double]$l.lat; longitude = [double]$l.lng
        roomTypes = @(Get-RoomTypes $l $p.roomTypes)
    }
    Invoke-Api PUT "/api/owner/properties/$($p.id)" $body -Token $Token | Out-Null
}

# ---------- Start ----------
$data = Get-Content -Raw -Encoding UTF8 $DataFile | ConvertFrom-Json
$hosts = @($data.hosts)
$listings = @($data.listings)
Write-Host "bookadeal demo listings: $($hosts.Count) hosts, $($listings.Count) listings -> $BaseUrl" -ForegroundColor Cyan

Write-Host "Waking the site (a sleeping free Render service can take ~30 s)..."
$meta = Invoke-Api GET "/api/meta" -TimeoutSec 150

# ---------- Pins and room types only, as admin ----------
if ($UpdateOnly) {
    $adminToken = Get-AdminToken
    $updated = 0; $current = 0; $missing = 0
    for ($h = 0; $h -lt $hosts.Count; $h++) {
        $email = $hosts[$h].email.ToLowerInvariant()
        # Into a variable first: Windows PowerShell 5.1 hands a JSON array on as one object otherwise.
        $found = Invoke-Api GET "/api/admin/properties?q=$([uri]::EscapeDataString($email))" -Token $adminToken
        $onSite = @(@($found) | Where-Object { ([string]$_.ownerEmail).ToLowerInvariant() -eq $email })
        for ($i = $h * 5; $i -lt [Math]::Min(($h + 1) * 5, $listings.Count); $i++) {
            $l = $listings[$i]
            $match = $onSite | Where-Object { $_.name -eq $l.name } | Select-Object -First 1
            if (-not $match) { $missing++; continue }
            try {
                $p = Invoke-Api GET "/api/owner/properties/$($match.id)" -Token $adminToken
                if (Test-Outdated $p $l) { Set-PinAndRooms $p $l $adminToken; $updated++ } else { $current++ }
            } catch { $failures.Add("$($l.name): $($_.Exception.Message)") }
        }
        if (($h + 1) % 10 -eq 0) { Write-Host "  hosts $($h + 1)/$($hosts.Count): $updated updated so far" }
    }
    Write-Host "Pins and room types: $updated updated, $current already up to date, $missing not on the site (run without -UpdateOnly to create them)." -ForegroundColor Green
    Write-Failures
    return
}

if (-not $HostPassword) { $HostPassword = Read-Host "Choose a password for the $($hosts.Count) demo hosts (8+ characters; all hosts share it)" -AsSecureString }
$hostPasswordText = ConvertTo-PlainText $HostPassword
if ($hostPasswordText.Length -lt 8) { throw "The host password needs at least 8 characters." }

# ---------- Hosts ----------
$tokens = @{}
$existing = @{}
for ($h = 0; $h -lt $hosts.Count; $h++) {
    $hostInfo = $hosts[$h]
    try {
        $auth = Invoke-Api POST "/api/auth/register" @{ fullName = $hostInfo.fullName; email = $hostInfo.email; password = $hostPasswordText; asOwner = $true }
        Write-Host ("  + host  {0,-22} {1}" -f $hostInfo.fullName, $hostInfo.email)
    } catch {
        if ($_.Exception.Data["Status"] -ne 409) { throw }
        $auth = Invoke-Api POST "/api/auth/login" @{ email = $hostInfo.email; password = $hostPasswordText }
        Write-Host ("  = host  {0,-22} {1} (already registered, signed in)" -f $hostInfo.fullName, $hostInfo.email) -ForegroundColor DarkGray
    }
    $token = $auth.token
    if ($auth.user.role -eq "Guest") { $token = (Invoke-Api POST "/api/auth/become-owner" -Token $token).token }
    $tokens[$h] = $token
    $mine = Invoke-Api GET "/api/owner/properties" -Token $token   # a variable first, as above
    $existing[$h] = @($mine)
}

# ---------- Listings ----------
$created = New-Object System.Collections.Generic.List[int]
$skipped = 0
$pinned = 0
for ($i = 0; $i -lt $listings.Count; $i++) {
    $l = $listings[$i]
    $h = [int][Math]::Floor($i / 5)   # an [int] key: hashtables treat 0.0 and 0 as different keys
    # @(...) first: Windows PowerShell 5.1 passes a JSON array down the pipeline as one object.
    $already = @($existing[$h]) | Where-Object { $_.name -eq $l.name } | Select-Object -First 1
    if ($already) {
        try {
            if (Test-Outdated $already $l) { Set-PinAndRooms $already $l $tokens[$h]; $pinned++ } else { $skipped++ }
        } catch { $failures.Add("$($l.name): $($_.Exception.Message)") }
        continue
    }

    $photos = @(@($l.photos) | ForEach-Object { $unsplash -f $_ })

    $body = @{
        name                          = $l.name
        type                          = $l.type
        description                   = "$($l.blurb)`n`n$($details[$l.type])"
        city                          = $l.city
        area                          = $l.area
        address                       = "$($l.area), $($l.city)"
        distanceFromCenterKm          = [double]$l.km
        stars                         = [int]$l.stars
        roomTypes                     = @(Get-RoomTypes $l @())
        latitude                      = [double]$l.lat
        longitude                     = [double]$l.lng
        autoAcceptDiscountPercent     = [decimal]$l.instant
        manualApprovalDiscountPercent = [decimal]$l.approval
        photos                        = $photos
        facilities                    = @($l.facilities)
        tags                          = @($l.tags)
    }
    try {
        $p = Invoke-Api POST "/api/owner/properties" $body -Token $tokens[$h]
    } catch {
        $failures.Add("$($l.name): $($_.Exception.Message)")
        continue
    }
    $created.Add([int]$p.id)
    Write-Host ("  + {0,3}/{1}  {2,-34} {3,-12} EUR {4,4} by {5}" -f ($i + 1), $listings.Count, $l.name, $l.city, $l.price, $hosts[$h].fullName)
}
Write-Host "Listings created: $($created.Count), updated (map pin or room types): $pinned, already up to date: $skipped." -ForegroundColor Cyan
Write-Host "They are live on $BaseUrl" -ForegroundColor Green
Write-Failures
