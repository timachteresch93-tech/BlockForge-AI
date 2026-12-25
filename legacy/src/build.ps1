# Setzt den Prototyp aus Vorlage, Skripten, Schriften und Logo zu einer Datei zusammen.
param([string]$Vorlage = "$PSScriptRoot\original.html", [string]$Assets = "$PSScriptRoot\assets", [string]$Ziel = "$PSScriptRoot\..\blockforge_ai.html")
$ErrorActionPreference = 'Stop'
$u = New-Object Text.UTF8Encoding $false
function Read-Txt($p) { [IO.File]::ReadAllText($p, $u) }
function Get-B64($p) { [Convert]::ToBase64String([IO.File]::ReadAllBytes($p)) }
$lines = [IO.File]::ReadAllLines($Vorlage, $u)
function Get-Range($a, $b) { $lines[($a - 1)..($b - 1)] -join "`n" }
function Set-Part([string]$text, [string]$old, [string]$new) { if (-not $text.Contains($old)) { throw "Textstelle fehlt: $old" }; $text.Replace($old, $new) }

$css = (Get-Range 41 276) + (Read-Txt "$PSScriptRoot\style.css")
$fonts = "@font-face{font-family:'Inter';font-weight:400 700;src:url(data:font/woff2;base64,$(Get-B64 "$Assets\Inter.woff2")) format('woff2')}@font-face{font-family:'JetBrains Mono';font-weight:400 600;src:url(data:font/woff2;base64,$(Get-B64 "$Assets\JetBrainsMono.woff2")) format('woff2')}"
$tw = Set-Part (Get-Range 14 38) "colors: {" "opacity: { 12: '0.12' }, colors: { emerald: { 300: 'color-mix(in srgb, rgb(var(--a1)) 65%, white)', 400: 'rgb(var(--a1) / <alpha-value>)', 500: 'rgb(var(--a1) / <alpha-value>)' }, cyan: { 300: 'color-mix(in srgb, rgb(var(--a2)) 70%, white)', 400: 'rgb(var(--a2) / <alpha-value>)', 500: 'rgb(var(--a2) / <alpha-value>)' },"
$tailwind = (Read-Txt "$Assets\tailwind.js") -replace '</script', '<\/script'

# Seitenleiste: Startseite zuerst, kurze Namen unter den Symbolen, UI-Kit durch die Anleitung ersetzt
$nav = Get-Range 334 369
$work = Get-Range 337 339
$nav = Set-Part $nav ($work + "`n") ''
$nav = Set-Part $nav (Get-Range 340 342) ((Get-Range 340 342) + "`n" + $work)
$nav = [regex]::Replace($nav, '(?s)<button data-page="design-system".*?</button>', '<button data-page="guide" onclick="navigate(''guide'')" title="Anleitung" class="nav-btn relative w-11 h-11 rounded-xl border border-transparent flex items-center justify-center text-bf-muted hover:text-bf-text hover:bg-white/5 transition"><svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 015 .8c0 1.7-2.5 2.2-2.5 3.7M12 17h.01"/></svg></button>')
foreach ($n in @('Startseite', 'Start'), @('Arbeitsbereich', 'Projekt'), @('Neues Projekt', 'Neu'), @('Fehlerbehebung', 'Fehler'), @('Ersteinrichtung', 'KI')) { $nav = Set-Part $nav "title=""$($n[0])""" "title=""$($n[1])""" }
$ws = Get-Range 377 554
$ws = $ws.Replace("`r", '')
$ws = Set-Part $ws '<span class="text-[15px] font-semibold text-bf-text truncate" id="wsProjectName">SkyBlockCore</span>' '<button onclick="renameProject()" title="Umbenennen" class="text-[15px] font-semibold text-bf-text truncate max-w-[220px]" id="wsProjectName"></button>'
$ws = Set-Part $ws 'KI bereit • Qwen2.5-Coder-14B' ''
$ws = Set-Part $ws "<button onclick=""navigate('new-project')"" title=""Neues Projekt"" class=""p-1" '<span class="flex"><button onclick="exportProject()" title="Als ZIP exportieren" aria-label="Als ZIP exportieren" class="p-1 text-bf-muted hover:text-bf-text rounded hover:bg-white/5"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg></button><button onclick="newFile()" title="Neue Datei" aria-label="Neue Datei" class="p-1'
$ws = [regex]::Replace($ws, '(<path d="M12 5v14M5 12h14"/></svg>\s*</button>)(\s*</div>\s*<div class="flex-1 overflow-y-auto py-2)', '$1</span>$2')
$ws = [regex]::Replace($ws, '(?s)<div class="space-y-1">\s*<button onclick="switchProject.*?</button>\s*</div>(\s*</div>\s*</aside>)', '<div class="space-y-1" id="recentProjects"></div>$1')
$ws = Set-Part $ws "addMockAttachment('gui_skizze.png','image')" "pickAttach('image')"
$ws = Set-Part $ws "addMockAttachment('config.yml','file')" "pickAttach('file')"
$ws = Set-Part $ws "addMockAttachment('src/modules/','folder')" "pickAttach('folder')"
$ws = Set-Part $ws "addMockAttachment('vorlage_shop.zip','zip')" "pickAttach('zip')"
$ws = Set-Part $ws 'onclick="togglePlusMenu()"' 'onclick="$(''plusDropdown'').classList.toggle(''hidden'')" aria-label="Anhang hinzufügen"'
$ws = Set-Part $ws "onclick=""showToast('Spracheingabe bereit (Demo)', 'info')""" "onclick=""toggleMic('wsChatInput',this)"" aria-label=""Spracheingabe"""
$ws = Set-Part $ws '<span class="text-[11px] text-bf-muted font-mono">Maven Build • JDK 21</span>' '<span id="consoleInfo" class="text-[11px] text-bf-muted font-mono"></span>'
$ws = Set-Part $ws 'IslandManager.java</span>' '</span>'
$ws = Set-Part $ws "<button onclick=""navigate('server')"" class=""px-3" "<button onclick=""testPlugin()"" title=""Baut das Projekt und startet den Testserver"" class=""px-3"
$ws = Set-Part $ws "                Testserver`n" "                Testen`n"
$ws = Set-Part (Set-Part $ws '>Code-Editor</button>' '>Code</button>') '>Änderungen (Diff)</button>' '>Änderungen</button>'
if ($ws -match 'switchProject|Demo\)|Mock') { throw 'Alte Attrappen im Arbeitsbereich gefunden' }

$pages = ('home', 'new-project', 'setup', 'debug', 'history', 'server', 'guide' | ForEach-Object { "<section id=""page-$_"" class=""page hidden flex-1 min-h-0 overflow-y-auto p-8""></section>" }) -join "`n"
$pages += "`n<section id=""page-settings"" class=""page hidden flex-1 min-h-0 overflow-hidden""></section>"
$js = (Read-Txt "$PSScriptRoot\templates.js") + "`n" + (Read-Txt "$PSScriptRoot\legal.js") + "`nconst ICON='data:image/png;base64,$(Get-B64 "$Assets\icon.png")', LOGO='data:image/png;base64,$(Get-B64 "$Assets\logo.png")';`n" + (Read-Txt "$PSScriptRoot\live.js") + "`n" + (Read-Txt "$PSScriptRoot\app.js")
$pack = "{'26.4.1':'129.0','26.4':'129.0','26.3':'121.0','26.2':'107.1','26.1.2':'101.1','26.1.1':'101.1','26.1':'101.1','1.21.11':'94.1','1.21.10':'88.0','1.21.9':'88.0','1.21.8':'81','1.21.7':'81','1.21.6':'80','1.21.5':'71','1.21.4':'61','1.21.3':'57','1.21.2':'57','1.21.1':'48','1.21':'48','1.20.6':'41','1.20.5':'41','1.20.4':'26','1.20.3':'26','1.20.2':'18','1.20.1':'15','1.20':'15','1.19.4':'12','1.19.3':'10','1.19.2':'10','1.19.1':'10','1.19':'10','1.18.2':'9','1.18.1':'8'}"
$js = Set-Part $js '/*PACK*/{}/*ENDPACK*/' $pack
if ($js -match '</script') { throw 'Script-Ende im JavaScript' }

$html = @"
<!DOCTYPE html>
<html lang="de" class="dark">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src http://localhost:* http://127.0.0.1:*; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>BlockForge AI</title>
<link rel="icon" type="image/png" href="data:image/png;base64,$(Get-B64 "$Assets\icon.png")">
<script>$tailwind</script>
<script>$tw</script>
<style>$fonts
$css</style>
</head>
<body>
<div id="appFrame" class="app-frame">
<header class="h-10 bg-[#0D1014] border-b border-bf-border flex items-center justify-between px-3 shrink-0 z-30">
<div class="flex items-center gap-2.5"><img data-icon class="w-6 h-6" alt=""><span class="text-[12.5px] font-semibold">BlockForge <span class="accent-text font-bold">AI</span></span><span class="text-[11px] text-bf-muted">Minecraft Mods &amp; Plugins</span></div>
<button onclick="openSearch()" class="w-64 text-left text-[12px] text-bf-muted bg-bf-surface border border-bf-border rounded-md px-3 py-1 flex justify-between"><span>Suchen</span><kbd class="font-mono text-[10.5px]">Strg K</kbd></button>
<button onclick="document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()" class="text-[12px] text-bf-muted hover:text-bf-text px-2">Vollbild</button>
</header>
<div id="globalBanner" class="hidden" role="status"></div>
<div class="flex flex-1 min-h-0 overflow-hidden">
$nav
<main class="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative bg-bf-bg">
$ws
$pages
</main></div></div>
<dialog id="dlg"></dialog>
<div id="toast" role="status" popover="manual" class="fixed bottom-5 right-5 z-50 hidden max-w-md bg-bf-surface border border-bf-border rounded-xl px-4 py-2.5 shadow-2xl flex items-center gap-2.5 text-[13px] text-bf-text"><span id="toastDot"></span><span id="toastMsg"></span></div>
<script>
$js
</script>
</body>
</html>
"@
$html = $html.Replace(' popover="manual"', '').Replace('page flex flex-col flex-1', 'page hidden flex flex-col flex-1')
[IO.File]::WriteAllText($Ziel, $html, $u)
"Fertig: $((Get-Item $Ziel).Length) Bytes"
