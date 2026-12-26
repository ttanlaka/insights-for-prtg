<#
.SYNOPSIS
Opens a dashboard with all failures from your PRTG server in the browser.

.DESCRIPTION
Runs a small web server that only this PC can reach. It passes the browser's questions on to PRTG,
so the API key never ends up in the browser. It only reads from PRTG and never changes anything.
Start it by double-clicking "Start Dashboard.cmd".
#>
param([int]$Port = 8790, [switch]$NoBrowser, [string]$DataFolder = "$PSScriptRoot\data", [string]$ShortcutFolder = [Environment]::GetFolderPath('Desktop'))
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -gt 5) { throw 'Please start this with "Start Dashboard.cmd". It uses the PowerShell that comes with Windows.' }

$utf8 = New-Object System.Text.UTF8Encoding $false
$keyFile = "$DataFolder\key.json"
$script:active = @()                     # addresses and keys of all servers while the app is running
$bytes = New-Object byte[] 24
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = [BitConverter]::ToString($bytes).Replace('-', '')   # only the page we open knows this

[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
Add-Type @'
using System.Net; using System.Security.Cryptography.X509Certificates;
public class PrtgCertificates : ICertificatePolicy {
  public static string TrustedHost = "";
  public bool CheckValidationResult(ServicePoint p, X509Certificate c, WebRequest r, int problem) {
    return problem == 0 || (TrustedHost != "" && r.RequestUri.Authority == TrustedHost);
  }
}
'@
[Net.ServicePointManager]::CertificatePolicy = New-Object PrtgCertificates

function Get-ServerId([string]$Server) {      # also the name of the history file, so it must stay the same
    $hash = [Security.Cryptography.SHA256]::Create().ComputeHash($utf8.GetBytes($Server.ToLower()))
    [BitConverter]::ToString($hash, 0, 6).Replace('-', '').ToLower()
}
function Get-ServerName($Name, [string]$Server) {
    $n = ([string]$Name).Trim(); if (-not $n) { $n = ([uri]$Server).Host }
    $n.Substring(0, [Math]::Min(40, $n.Length))
}
function Get-SavedServers {
    if (-not (Test-Path $keyFile)) { return }
    try { $file = Get-Content $keyFile -Raw -Encoding UTF8 | ConvertFrom-Json } catch { return }
    # Before version 0.6 there was only one server in this file.
    foreach ($k in $(if ($file.PSObject.Properties['servers']) { $file.servers } else { $file })) {
        try {
            $plain = (New-Object Net.NetworkCredential '', (ConvertTo-SecureString $k.key)).Password
            @{ Id = Get-ServerId $k.server; Name = Get-ServerName $k.name $k.server; Server = [string]$k.server; Key = $plain; Trust = [bool]$k.trust; Saved = $true }
        }
        catch { }                            # saved by another Windows account
    }
}
function Save-Servers($List) {
    if (-not @($List).Count) { if (Test-Path $keyFile) { Remove-Item $keyFile }; return }
    [void][IO.Directory]::CreateDirectory($DataFolder)
    $safe = @($List | ForEach-Object { @{ name = $_.Name; server = $_.Server; trust = $_.Trust; key = (ConvertTo-SecureString $_.Key -AsPlainText -Force | ConvertFrom-SecureString) } })   # only this Windows user can read the keys
    [IO.File]::WriteAllText($keyFile, (@{ v = 2; servers = $safe } | ConvertTo-Json -Depth 4), $utf8)
}
function Get-Target($Request) {
    $id = $Request.QueryString['server']; $t = $script:active | Where-Object { $_.Id -eq $id } | Select-Object -First 1
    if (-not $t) { throw 'Not connected.' }
    $t
}
function Get-Public($List) { , @($List | Where-Object { $_ } | ForEach-Object { @{ id = $_.Id; name = $_.Name; server = $_.Server; saved = [bool]$_.Saved } }) }
function Test-Reach($Target) {
    # A switched-off server would block the app for a long time. Ask quickly first, unless a proxy is in between.
    $u = [uri]$Target.Server; $proxy = [Net.WebRequest]::DefaultWebProxy
    if ($proxy -and -not $proxy.IsBypassed($u)) { return }
    $tcp = New-Object Net.Sockets.TcpClient
    try { $wait = $tcp.BeginConnect($u.DnsSafeHost, $u.Port, $null, $null); if (-not $wait.AsyncWaitHandle.WaitOne(4000)) { throw 'PRTG could not be reached at this address. It did not answer.' } }
    finally { $tcp.Close() }
}
function Read-Prtg($Target, [string]$Query, [string]$Page = 'table.json') {
    [PrtgCertificates]::TrustedHost = if ($Target.Trust) { ([uri]$Target.Server).Authority } else { '' }
    $web = New-Object Net.WebClient
    $web.Encoding = [Text.Encoding]::UTF8
    try { $web.DownloadString("$($Target.Server)/api/$Page`?$Query&apitoken=$([uri]::EscapeDataString($Target.Key))") }
    catch {
        $e = $_.Exception; while ($e.InnerException) { $e = $e.InnerException }
        $w = $_.Exception.InnerException -as [Net.WebException]
        $code = if ($w -and $w.Response) { [int]$w.Response.StatusCode } else { 0 }
        if ($code -in 401, 403) { throw 'PRTG did not accept this API key.' }
        if ($w -and $w.Status -eq 'TrustFailure') { throw 'PRTG uses its own certificate. Tick the certificate box if this is your own server.' }
        if ($code) { throw "PRTG answered with error $code." }
        throw ('PRTG could not be reached at this address. ' + $e.Message.Replace($Target.Key, '***'))
    }
    finally { $web.Dispose() }
}
function Get-HistoryFile($Target) { "$DataFolder\history-$($Target.Id).json" }
function Send($Context, [int]$Code, [string]$Type, [string]$Text) {
    $b = $utf8.GetBytes($Text); $r = $Context.Response
    $r.StatusCode = $Code; $r.ContentType = "$Type; charset=utf-8"; $r.ContentLength64 = $b.Length
    $r.Headers.Add('Cache-Control', 'no-store'); $r.Headers.Add('X-Content-Type-Options', 'nosniff'); $r.Headers.Add('X-Frame-Options', 'DENY')
    $r.OutputStream.Write($b, 0, $b.Length); $r.Close()
}
function Send-Json($Context, $Data) { Send $Context 200 'application/json' ($Data | ConvertTo-Json -Compress -Depth 5) }
function Read-Body($Request) { $s = New-Object IO.StreamReader $Request.InputStream, $utf8; try { $s.ReadToEnd() } finally { $s.Dispose() } }

function Invoke-Route($c) {
    $q = $c.Request; $path = $q.Url.AbsolutePath
    if ($q.UserHostName -ne "localhost:$Port") { Send $c 403 'text/plain' 'Not allowed'; return }
    if ($path -eq '/') { Send $c 200 'text/html' ([IO.File]::ReadAllText("$PSScriptRoot\dashboard.html", $utf8)); return }
    if ($path -notlike '/api/*') { Send $c 404 'text/plain' 'Not found'; return }
    if ($q.Headers['X-Secret'] -cne $secret) { Send $c 403 'text/plain' 'Please start the app again.'; return }
    switch ("$($q.HttpMethod) $path") {
        'GET /api/status' { Send-Json $c @{ servers = (Get-Public (Get-SavedServers)) } }
        'POST /api/open' {      # a saved key only ever goes to its own server
            $new = @(Get-SavedServers | Where-Object { $script:active.Id -notcontains $_.Id })
            $script:active = @($new) + @($script:active); Send-Json $c @{ servers = (Get-Public $script:active) }
        }
        'POST /api/connect' {
            $b = Read-Body $q | ConvertFrom-Json
            $server = ([string]$b.server).Trim().TrimEnd('/')
            if ($server -notmatch '^https?://') { $server = "https://$server" }
            $u = $null
            if (-not [uri]::TryCreate($server, 'Absolute', [ref]$u) -or -not $u.Host) { throw 'This address does not look right.' }
            if (-not $b.key) { throw 'Please paste your API key.' }
            $server = $u.GetLeftPart('Authority')
            $t = @{ Id = Get-ServerId $server; Name = Get-ServerName $b.name $server; Server = $server; Key = ([string]$b.key).Trim(); Trust = [bool]$b.trust; Saved = [bool]$b.remember }
            if (-not $b.name) { $same = @($script:active) + @(Get-SavedServers) | Where-Object { $_.Id -eq $t.Id } | Select-Object -First 1; if ($same) { $t.Name = $same.Name } }
            Test-Reach $t
            $answer = Read-Prtg $t 'content=sensors&columns=objid&count=1' | ConvertFrom-Json
            if (-not $answer.PSObject.Properties['sensors']) { throw 'This address answered, but it does not look like PRTG.' }
            $script:active = @($script:active | Where-Object { $_.Id -ne $t.Id }) + $t
            if ($t.Saved) { Save-Servers (@(Get-SavedServers | Where-Object { $_.Id -ne $t.Id }) + $t) }
            Send-Json $c @{ id = $t.Id; name = $t.Name; server = $t.Server; saved = $t.Saved }
        }
        'POST /api/rename' {
            $b = Read-Body $q | ConvertFrom-Json; $saved = @(Get-SavedServers)
            foreach ($t in @($script:active) + $saved) { if ($t.Id -eq $b.id) { $t.Name = Get-ServerName $b.name $t.Server } }
            if ($saved.Id -contains $b.id) { Save-Servers $saved }
            Send-Json $c @{ ok = $true }
        }
        'POST /api/forget' {
            $b = Read-Body $q | ConvertFrom-Json
            $script:active = @($script:active | Where-Object { $_.Id -ne $b.id })
            $saved = @(Get-SavedServers); if ($saved.Id -contains $b.id) { Save-Servers @($saved | Where-Object { $_.Id -ne $b.id }) }
            Send-Json $c @{ ok = $true }
        }
        'GET /api/table' {
            $t = Get-Target $q
            $start = [int]$q.QueryString['start']
            $query = switch ($q.QueryString['content']) {
                'sensors' { 'content=sensors&columns=objid,name,device,group,parentid,status,message,lastvalue,tags,lastdown' }
                'messages' { "content=messages&columns=objid,datetime,status,message&filter_drel=$(if ($q.QueryString['span'] -in 'today', '7days') { $q.QueryString['span'] } else { '12months' })" + ((601, 603, 604, 605, 606, 607, 608, 609, 610, 615 | ForEach-Object { "&filter_status=$_" }) -join '') }
                default { throw 'Unknown table.' }
            }
            if ($start -eq 0 -and $q.QueryString['content'] -eq 'sensors') { Test-Reach $t }
            Send $c 200 'application/json' (Read-Prtg $t "$query&count=2500&start=$start")
        }
        'GET /api/trend' {      # one value per day for one sensor
            $t = Get-Target $q
            $day = [datetime]::Today
            Send $c 200 'application/json' (Read-Prtg $t "id=$([int]$q.QueryString['id'])&avg=86400&sdate=$($day.AddDays(-60).ToString('yyyy-MM-dd-HH-mm-ss'))&edate=$($day.ToString('yyyy-MM-dd-HH-mm-ss'))&usecaption=1" 'historicdata.json')
        }
        'GET /api/values' {     # averages for one sensor and one period
            $t = Get-Target $q; $avg = [int]$q.QueryString['avg']; $from = [long]$q.QueryString['from']; $to = [long]$q.QueryString['to']
            if ($avg -notin 300, 900, 3600, 21600 -or $to -le $from -or ($to - $from) / $avg -gt 2000) { throw 'This period is not possible.' }
            $say = { param($s) [DateTimeOffset]::FromUnixTimeSeconds($s).LocalDateTime.ToString('yyyy-MM-dd-HH-mm-ss') }
            Send $c 200 'application/json' (Read-Prtg $t "id=$([int]$q.QueryString['id'])&avg=$avg&sdate=$(& $say $from)&edate=$(& $say $to)&usecaption=1" 'historicdata.json')
        }
        'GET /api/settings' { $f = (Get-HistoryFile (Get-Target $q)).Replace('history-', 'settings-'); Send $c 200 'application/json' $(if (Test-Path $f) { [IO.File]::ReadAllText($f, $utf8) } else { 'null' }) }
        'POST /api/settings' {
            $f = (Get-HistoryFile (Get-Target $q)).Replace('history-', 'settings-'); $text = Read-Body $q; [void]($text | ConvertFrom-Json)
            [void][IO.Directory]::CreateDirectory($DataFolder); [IO.File]::WriteAllText($f, $text, $utf8); Send-Json $c @{ ok = $true }
        }
        'GET /api/history' { $f = Get-HistoryFile (Get-Target $q); Send $c 200 'application/json' $(if (Test-Path $f) { [IO.File]::ReadAllText($f, $utf8) } else { 'null' }) }
        'POST /api/history' {
            $f = Get-HistoryFile (Get-Target $q); $text = Read-Body $q
            if ($text -notlike '{"v":1,*}') { throw 'The history was not saved, because it is incomplete.' }
            [void][IO.Directory]::CreateDirectory($DataFolder)
            [IO.File]::WriteAllText("$f.new", $text, $utf8)
            if (Test-Path $f) { [IO.File]::Replace("$f.new", $f, "$f.bak") } else { [IO.File]::Move("$f.new", $f) }
            Send-Json $c @{ ok = $true }
        }
        'POST /api/shortcut' {
            $link = (New-Object -ComObject WScript.Shell).CreateShortcut("$ShortcutFolder\Insights for PRTG.lnk")
            $link.TargetPath = "$PSScriptRoot\Start Dashboard.cmd"; $link.WorkingDirectory = $PSScriptRoot
            $link.IconLocation = "$PSScriptRoot\icon.ico"; $link.WindowStyle = 7     # the black window starts minimized
            $link.Save(); Send-Json $c @{ ok = $true }
        }
        'POST /api/alive' { Send-Json $c @{ ok = $true } }
        'POST /api/quit' { $script:run = $false; Send-Json $c @{ ok = $true } }
        default { Send $c 404 'text/plain' 'Not found' }
    }
}

for ($try = 0; ; $try++) {
    $listener = New-Object Net.HttpListener
    $listener.Prefixes.Add("http://localhost:$Port/")
    try { $listener.Start(); break } catch { if ($try -ge 20) { throw }; $Port++ }
}
$address = "http://localhost:$Port/#$secret"
Write-Host ''
Write-Host '  Insights for PRTG is running.' -ForegroundColor Green
Write-Host '  It opens in its own window. Keep this window open while you use it.'
Write-Host "  If no window opens, go to: $address"
Write-Host ''
if (-not $NoBrowser) {
    # Edge can show the page in a window of its own. Without Edge, use the normal browser.
    $edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($edge) { Start-Process $edge "--app=$address", '--window-size=1500,940' } else { Start-Process $address }
}

$script:run = $true
try {
    while ($script:run) {
        $wait = $listener.BeginGetContext($null, $null)
        $quiet = 0      # counts half seconds, so a sleeping PC does not end the app
        while (-not $wait.AsyncWaitHandle.WaitOne(500)) {
            if (++$quiet -gt 1200) { Write-Host '  The browser page was closed, so the app stops too.'; return }
        }
        $context = $listener.EndGetContext($wait)
        try { Invoke-Route $context }
        catch { try { Send $context 400 'text/plain' $_.Exception.Message } catch { } }
    }
}
finally { $listener.Close() }
