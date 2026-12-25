# Baut "BlockForge AI.exe" mit dem in Windows enthaltenen C#-Compiler.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
& "$PSScriptRoot\..\build.ps1"
Add-Type -AssemblyName System.Drawing
# Icon mit mehreren Größen aus dem Logo erzeugen
$src = [Drawing.Image]::FromFile("$PSScriptRoot\..\assets\icon.png"); $pngs = @()
foreach ($n in 16, 24, 32, 48, 64, 128, 256) {
    $b = New-Object Drawing.Bitmap $n, $n; $g = [Drawing.Graphics]::FromImage($b)
    $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.DrawImage($src, 0, 0, $n, $n)
    $m = New-Object IO.MemoryStream; $b.Save($m, [Drawing.Imaging.ImageFormat]::Png); $pngs += , @($n, $m.ToArray()); $g.Dispose(); $b.Dispose()
}
$src.Dispose()
$ico = New-Object IO.MemoryStream; $w = New-Object IO.BinaryWriter $ico
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pngs.Count); $off = 6 + 16 * $pngs.Count
foreach ($p in $pngs) { $w.Write([byte]($p[0] % 256)); $w.Write([byte]($p[0] % 256)); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$p[1].Length); $w.Write([uint32]$off); $off += $p[1].Length }
foreach ($p in $pngs) { $w.Write([byte[]]$p[1]) }
[IO.File]::WriteAllBytes("$PSScriptRoot\app.ico", $ico.ToArray())

$lib = "$PSScriptRoot\lib"
& C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$root\BlockForge AI.exe" "/win32icon:$PSScriptRoot\app.ico" "/win32manifest:$PSScriptRoot\app.manifest" `
    /r:Microsoft.VisualBasic.dll /r:System.Net.Http.dll /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll "/r:$lib\Microsoft.Web.WebView2.Core.dll" "/r:$lib\Microsoft.Web.WebView2.WinForms.dll" `
    "/res:$root\blockforge_ai.html,app.html" "/res:$lib\Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.Core.dll" "/res:$lib\Microsoft.Web.WebView2.WinForms.dll,Microsoft.Web.WebView2.WinForms.dll" "/res:$lib\WebView2Loader.dll,WebView2Loader.dll" "$PSScriptRoot\Program.cs" "$PSScriptRoot\Tools.cs" "$PSScriptRoot\Ai.cs" "$PSScriptRoot\Server.cs"
if ($LASTEXITCODE) { throw 'Kompilieren fehlgeschlagen' }
Get-Item "$root\BlockForge AI.exe" | ForEach-Object { "EXE: $($_.FullName), $($_.Length) Bytes" }
