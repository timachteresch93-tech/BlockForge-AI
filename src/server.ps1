# Kleiner Webserver, nur auf diesem PC erreichbar. Liefert ausschließlich blockforge_ai.html aus.
param([int]$Port = 8787, [switch]$KeinBrowser)
$file = Join-Path $PSScriptRoot '..\blockforge_ai.html'
$l = New-Object Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
try { $l.Start() } catch { Write-Host "Port $Port ist belegt. Vielleicht läuft BlockForge schon: http://localhost:$Port/"; if (-not $KeinBrowser) { Start-Process "http://localhost:$Port/" }; exit 1 }
Write-Host "BlockForge AI läuft unter http://localhost:$Port/"
Write-Host 'Dieses Fenster offen lassen. Zum Beenden schließen.'
if (-not $KeinBrowser) { Start-Process "http://localhost:$Port/" }
while ($l.IsListening) {
    $c = $l.GetContext()
    try {
        if ($c.Request.Url.AbsolutePath -eq '/' -and $c.Request.HttpMethod -eq 'GET') {
            $b = [IO.File]::ReadAllBytes($file)
            $c.Response.ContentType = 'text/html; charset=utf-8'
            $c.Response.Headers.Add('Cache-Control', 'no-store')
            $c.Response.Headers.Add('X-Frame-Options', 'DENY')
            $c.Response.OutputStream.Write($b, 0, $b.Length)
        } else { $c.Response.StatusCode = 404 }
    } catch { } finally { try { $c.Response.Close() } catch { } }
}
