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
$script:prtg = $null                     # address and key while the app is running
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

function Get-SavedKey {
    if (-not (Test-Path $keyFile)) { return $null }
    try {
        $k = Get-Content $keyFile -Raw | ConvertFrom-Json
        $plain = (New-Object Net.NetworkCredential '', (ConvertTo-SecureString $k.key)).Password
        @{ Server = [string]$k.server; Key = $plain; Trust = [bool]$k.trust }
    }
    catch { $null }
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
function Get-HistoryFile {
    if (-not $script:prtg) { throw 'Not connected.' }
    $hash = [Security.Cryptography.SHA256]::Create().ComputeHash($utf8.GetBytes($script:prtg.Server.ToLower()))
    "$DataFolder\history-$([BitConverter]::ToString($hash, 0, 6).Replace('-', '').ToLower()).json"
}
function Send($Context, [int]$Code, [string]$Type, [string]$Text) {
    $b = $utf8.GetBytes($Text); $r = $Context.Response
    $r.StatusCode = $Code; $r.ContentType = "$Type; charset=utf-8"; $r.ContentLength64 = $b.Length
    $r.Headers.Add('Cache-Control', 'no-store'); $r.Headers.Add('X-Content-Type-Options', 'nosniff'); $r.Headers.Add('X-Frame-Options', 'DENY')
    $r.OutputStream.Write($b, 0, $b.Length); $r.Close()
}
function Send-Json($Context, $Data) { Send $Context 200 'application/json' ($Data | ConvertTo-Json -Compress) }
function Read-Body($Request) { $s = New-Object IO.StreamReader $Request.InputStream, $utf8; try { $s.ReadToEnd() } finally { $s.Dispose() } }

function Invoke-Route($c) {
    $q = $c.Request; $path = $q.Url.AbsolutePath
    if ($q.UserHostName -ne "localhost:$Port") { Send $c 403 'text/plain' 'Not allowed'; return }
    if ($path -eq '/') { Send $c 200 'text/html' ([IO.File]::ReadAllText("$PSScriptRoot\dashboard.html", $utf8)); return }
    if ($path -notlike '/api/*') { Send $c 404 'text/plain' 'Not found'; return }
    if ($q.Headers['X-Secret'] -cne $secret) { Send $c 403 'text/plain' 'Please start the app again.'; return }
    switch ("$($q.HttpMethod) $path") {
        'GET /api/status' { $k = Get-SavedKey; Send-Json $c @{ saved = [bool]$k; server = $(if ($k) { $k.Server } else { '' }) } }
        'POST /api/connect' {
            $b = Read-Body $q | ConvertFrom-Json
            if ($b.saved) { $t = Get-SavedKey; if (-not $t) { throw 'There is no saved key.' } }     # a saved key only ever goes to its own server
            else {
                $server = ([string]$b.server).Trim().TrimEnd('/')
                if ($server -notmatch '^https?://') { $server = "https://$server" }
                $u = $null
                if (-not [uri]::TryCreate($server, 'Absolute', [ref]$u) -or -not $u.Host) { throw 'This address does not look right.' }
                if (-not $b.key) { throw 'Please paste your API key.' }
                $t = @{ Server = $u.GetLeftPart('Authority'); Key = ([string]$b.key).Trim(); Trust = [bool]$b.trust }
            }
            $answer = Read-Prtg $t 'content=sensors&columns=objid&count=1' | ConvertFrom-Json
            if (-not $answer.PSObject.Properties['sensors']) { throw 'This address answered, but it does not look like PRTG.' }
            $script:prtg = $t
            if (-not $b.saved -and $b.remember) {
                [void][IO.Directory]::CreateDirectory($DataFolder)
                $safe = ConvertTo-SecureString $t.Key -AsPlainText -Force | ConvertFrom-SecureString   # only this Windows user can read it
                [IO.File]::WriteAllText($keyFile, (@{ server = $t.Server; key = $safe; trust = $t.Trust } | ConvertTo-Json), $utf8)
            }
            Send-Json $c @{ server = $t.Server; version = [string]$answer.'prtg-version' }
        }
        'POST /api/forget' { if (Test-Path $keyFile) { Remove-Item $keyFile }; Send-Json $c @{ ok = $true } }
        'GET /api/table' {
            if (-not $script:prtg) { throw 'Not connected.' }
            $start = [int]$q.QueryString['start']
            $query = switch ($q.QueryString['content']) {
                'sensors' { 'content=sensors&columns=objid,name,device,group,parentid,status,message,lastvalue,tags,lastdown' }
                'messages' { "content=messages&columns=objid,datetime,status,message&filter_drel=$(if ($q.QueryString['span'] -in 'today', '7days') { $q.QueryString['span'] } else { '12months' })" + ((601, 603, 604, 605, 606, 607, 608, 609, 610, 615 | ForEach-Object { "&filter_status=$_" }) -join '') }
                default { throw 'Unknown table.' }
            }
            Send $c 200 'application/json' (Read-Prtg $script:prtg "$query&count=2500&start=$start")
        }
        'GET /api/trend' {      # one value per day for one sensor
            if (-not $script:prtg) { throw 'Not connected.' }
            $day = [datetime]::Today
            Send $c 200 'application/json' (Read-Prtg $script:prtg "id=$([int]$q.QueryString['id'])&avg=86400&sdate=$($day.AddDays(-60).ToString('yyyy-MM-dd-HH-mm-ss'))&edate=$($day.ToString('yyyy-MM-dd-HH-mm-ss'))&usecaption=1" 'historicdata.json')
        }
        'GET /api/settings' { $f = (Get-HistoryFile).Replace('history-', 'settings-'); Send $c 200 'application/json' $(if (Test-Path $f) { [IO.File]::ReadAllText($f, $utf8) } else { 'null' }) }
        'POST /api/settings' {
            $f = (Get-HistoryFile).Replace('history-', 'settings-'); $text = Read-Body $q; [void]($text | ConvertFrom-Json)
            [void][IO.Directory]::CreateDirectory($DataFolder); [IO.File]::WriteAllText($f, $text, $utf8); Send-Json $c @{ ok = $true }
        }
        'GET /api/history' { $f = Get-HistoryFile; Send $c 200 'application/json' $(if (Test-Path $f) { [IO.File]::ReadAllText($f, $utf8) } else { 'null' }) }
        'POST /api/history' {
            $f = Get-HistoryFile; $text = Read-Body $q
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
