// ============================================================================
// Eingebaute KI, echter Testserver und Anleitung
// ============================================================================

// ---------------------------------------------------------------- KI einrichten
const MODELS = [
  { id:'mimo-v2.6:9b-q4_K_M', name:'MiMo 9B', tag:'Gründlich', gb:6.6, vram:7.5, d:'Für Grafikkarten mit 8 GB Speicher oder mehr. Versteht auch Bilder.', lic:'MIT' },
  { id:'qwen3.5:9b-q4_K_M', name:'Qwen 9B', tag:'Alternative', gb:6.6, vram:7.5, d:'Etwa gleich groß wie MiMo, andere Stärken. Versteht auch Bilder.', lic:'Apache 2.0' },
  { id:'qwen3.5:4b-q4_K_M', name:'Qwen 4B', tag:'Schnell', gb:3.3, vram:3.5, d:'Für Grafikkarten ab 4 GB. Schneller, macht aber mehr Fehler.', lic:'Apache 2.0' },
  { id:'qwen3.5:2b-q4_K_M', name:'Qwen 2B', tag:'Klein', gb:1.9, vram:0, d:'Für schwache PCs. Nur für einfache Aufgaben geeignet.', lic:'Apache 2.0' }
];
const ENGINE_GB = 2.1;
let pc = {}, ai = { state:'off', installed:false, url:null }, aiJob = null, aiWait = null, aiError = '', pickedModel = null;
const ownAi = () => !!HOST && S().engine === 'eigen';
const modelName = id => MODELS.find(m => m.id === id)?.name || id;
const gbTxt = n => n.toFixed(1).replace('.', ',') + ' GB';
const recommended = () => MODELS.find(m => (pc.vram || 0) / 1073741824 >= m.vram) || MODELS[3];

function hostAi(m) {
  ai = m; if (m.state === 'work' && aiJob) { jobStep(1, m.text, m.pct); return; }
  if (aiWait && m.state !== 'work') { const f = aiWait; aiWait = null; f(m); return; }
  if (m.state === 'on') testOllama(true).then(ok => { if (!ok && !aiJob && S().aiMode === 'ollama') setBanner('warn', 'Es ist noch kein KI-Modell geladen.', [['KI auswählen', () => { setBanner(); navigate('setup'); }]]); });
  else if (m.state !== 'work') { ollama = { ok:false, reach:false, models:[], msg:m.text || 'Die KI ist noch nicht eingerichtet.' }; if (m.state === 'error') setBanner('error', m.text, [['KI neu starten', () => { setBanner(); HOST.postMessage({ t:'ai-start', install:false }); }]]); refreshAi(); }
  else renderStatus();
}
function refreshAi() { renderStatus(); if (page === 'setup') renderSetup(); if (page === 'settings') renderSettings(); if (page === 'home' && !$('homeInput')?.value) renderHome(); }
function jobStep(step, text, pct = -1) {
  if (!aiJob) return; const j = aiJob, phase = text.split(':')[0] + step;
  if (j.phase !== phase) Object.assign(j, { phase, t0:Date.now(), p0:Math.max(0, pct) });
  j.step = step; j.pct = pct; j.text = text; const dt = (Date.now() - j.t0) / 1000, left = pct > j.p0 && dt > 8 ? (100 - pct) * dt / (pct - j.p0) : 0;
  j.eta = left > 90 ? `noch etwa ${Math.round(left / 60)} Minuten` : left > 5 ? 'noch etwa eine Minute' : '';
  const b = $('jobBar'); if (b) { b.style.width = (pct < 0 ? 100 : pct) + '%'; b.classList.toggle('animate-soft-pulse', pct < 0); $('jobTxt').textContent = text; $('jobPct').textContent = pct < 0 ? '' : pct + ' %'; $('jobEta').textContent = j.eta; $('jobStep').textContent = `Schritt ${step} von 3`; }
  renderStatus();
}
// Ein Klick: KI-Programm laden und starten, Modell laden, kurz testen, einschalten.
async function setupAi(id) {
  if (aiJob) return; const m = MODELS.find(x => x.id === id), has = ollama.models.some(x => x.name === id), need = (has ? 0 : m ? m.gb : 0) + (ownAi() && !ai.installed ? 9 : 0) + 1;
  if (pc.free && pc.free / 1073741824 < need) { aiError = `Dafür brauchst du etwa ${Math.ceil(need)} GB freien Speicherplatz, frei sind ${gbTxt(pc.free / 1073741824)}.`; return refreshAi(); }
  aiError = ''; aiJob = { id, step:1, text:'Wird vorbereitet', pct:-1, ctl:new AbortController(), eta:'' }; refreshAi(); const sig = aiJob.ctl.signal; let ok = false;
  try {
    if (ownAi() && !ai.url) { const r = await new Promise(res => { aiWait = res; HOST.postMessage({ t:'ai-start', install:true }); }); if (r.state !== 'on') { if (r.text) throw new Error(r.text); throw new DOMException('', 'AbortError'); } }
    await testOllama(true); if (!ollama.reach) throw new Error(ollama.msg); if (sig.aborted) throw new DOMException('', 'AbortError');
    if (!ollama.models.some(x => x.name === id)) for (let n = 1; ; n++) {
      try { const parts = {}; await ndjson(await api('/api/pull', { method:'POST', body:JSON.stringify({ model:id, stream:true }), signal:sig }), j => { if (j.digest && j.total) parts[j.digest] = [j.completed || 0, j.total]; const v = Object.values(parts), all = Math.max(v.reduce((a, x) => a + x[1], 0), (m?.gb || 0) * 0.99e9), got = v.reduce((a, x) => a + x[0], 0); jobStep(2, j.total ? `${modelName(id)}: ${fmtSize(got)} von ${fmtSize(all)}` : 'KI-Modell wird vorbereitet', j.total ? Math.min(99, Math.floor(got / all * 100)) : -1); }); break; }
      catch (e) { if (sig.aborted || n === 4) throw e; jobStep(2, 'Verbindung unterbrochen, neuer Versuch', -1); await sleep(3000); }
    }
    jobStep(3, 'KI startet zum ersten Mal, das dauert kurz', -1);
    await ndjson(await api('/api/chat', { method:'POST', signal:sig, body:JSON.stringify({ model:id, stream:true, think:false, messages:[{ role:'user', content:'Antworte nur mit: Bereit' }], options:{ num_ctx:CTX[S().profile], num_predict:20 } }) }), () => {});
    S().model = id; S().aiMode = 'ollama'; ok = true;
  } catch (e) { if (!sig.aborted && e.name !== 'AbortError') aiError = 'Das hat nicht geklappt: ' + e.message; else showToast('Angehalten. Beim nächsten Mal geht es an dieser Stelle weiter.', 'info'); }
  aiJob = null; save(true); await testOllama(true); if (ok) { setBanner(); showToast(modelName(id) + ' ist bereit'); } refreshAi();
}
function cancelAi() { if (!aiJob) return; aiJob.ctl.abort(); if (aiWait) HOST.postMessage({ t:'ai-cancel' }); }
async function deleteModel(id) {
  if (run || aiJob) return showToast('Bitte warte, bis der laufende Vorgang fertig ist', 'info'); if (!await confirmDel(modelName(id) + ' löschen?', 'Das Modell wird vom PC entfernt. Du kannst es später neu herunterladen.')) return;
  try { const r = await api('/api/delete', { method:'DELETE', body:JSON.stringify({ model:id }) }); if (!r.ok) throw new Error('HTTP ' + r.status); showToast('Gelöscht'); } catch (e) { showToast('Löschen fehlgeschlagen: ' + e.message, 'error'); } await testOllama(true); refreshAi();
}
async function removeAi() { if (run || aiJob) return showToast('Bitte warte, bis der laufende Vorgang fertig ist', 'info'); if (await dialog({ title:'KI vom PC entfernen?', body:'Das KI-Programm und alle geladenen Modelle werden gelöscht. Deine Projekte bleiben erhalten.', ok:'Entfernen', danger:true })) HOST.postMessage({ t:'ai-remove' }); }
function noAi() { S().aiMode = 'demo'; save(true); setBanner(); renderStatus(); navigate('home'); }
function useAi(id) { S().model = id; S().aiMode = 'ollama'; save(true); testOllama(true); showToast(modelName(id) + ' wird jetzt benutzt'); }

function renderSetup() {
  const el = $('page-setup'), top = (t, s) => `<div class="text-center mb-7"><img src="${ICON}" class="w-14 h-14 mx-auto mb-4" alt=""><h1 class="text-[27px] font-bold tracking-tight">${t}</h1><p class="sub max-w-xl mx-auto">${s}</p></div>`;
  if (!HOST && !ollama.reach) return el.innerHTML = `<div class="max-w-2xl mx-auto pt-4">${top('KI einrichten', 'Du nutzt gerade die Browser-Version. Die KI mit einem Klick gibt es in der Windows-App „BlockForge AI.exe“.')}<div class="card p-6 text-[13.5px]"><p class="mb-4 text-bf-muted">Hast du das Programm Ollama schon auf diesem PC, kannst du es auch hier benutzen.</p><div class="flex gap-2"><button class="btn1" onclick="testOllama()">Vorhandene KI suchen</button><button class="btn2" onclick="noAi()">Nur mit Vorlagen arbeiten</button></div></div></div>`;
  if (aiJob) return el.innerHTML = `<div class="max-w-2xl mx-auto pt-4">${top(modelName(aiJob.id) + ' wird eingerichtet', 'Du musst nichts weiter tun. Lass die App dabei geöffnet. Du kannst dich inzwischen umsehen.')}<div class="card p-6"><div class="flex justify-between text-[12.5px] text-bf-muted mb-2"><span id="jobStep">Schritt ${aiJob.step} von 3</span><span id="jobEta">${aiJob.eta}</span></div><div class="h-3 bg-bf-bg rounded-full overflow-hidden" role="progressbar" aria-label="Fortschritt" aria-valuenow="${Math.max(0, aiJob.pct)}"><div id="jobBar" class="h-full accent-gradient rounded-full ${aiJob.pct < 0 ? 'animate-soft-pulse' : ''}" style="width:${aiJob.pct < 0 ? 100 : aiJob.pct}%"></div></div><div class="flex justify-between gap-4 mt-3 text-[13.5px]"><span id="jobTxt">${esc(aiJob.text)}</span><b id="jobPct">${aiJob.pct < 0 ? '' : aiJob.pct + ' %'}</b></div><div class="flex justify-between mt-6"><button class="btn2" onclick="navigate('guide')">Anleitung lesen</button><button class="btn2" onclick="cancelAi()">Anhalten</button></div></div></div>`;
  const rec = recommended().id, pick = pickedModel || (ollama.ok ? S().model : rec), has = id => ollama.models.some(m => m.name === id), m = MODELS.find(x => x.id === pick), ready = ollama.ok && S().aiMode === 'ollama', active = ready && S().model === pick;
  const extra = ollama.models.filter(x => !MODELS.some(y => y.id === x.name));
  el.innerHTML = `<div class="max-w-4xl mx-auto pt-2">${ready ? top('Deine KI ist bereit', `Aktiv ist ${esc(modelName(S().model))}. Sie läuft komplett auf deinem PC, ohne Konto und ohne laufende Kosten.`) : top('Willkommen! Wähle deine KI', 'Ein Klick genügt. BlockForge lädt alles herunter und schaltet die KI ein. Sie läuft komplett auf deinem PC, ohne Konto und ohne laufende Kosten.')}
  ${pc.gpu ? `<div class="text-center text-[12.5px] text-bf-muted mb-5">Dein PC: <b class="text-bf-text">${esc(pc.gpu)}</b>${pc.vram ? ` mit ${Math.round(pc.vram / 1073741824)} GB Grafikspeicher` : ''}, ${gbTxt(pc.free / 1073741824)} frei</div>` : ''}
  ${aiError ? `<div role="alert" class="border border-red-500/30 bg-red-500/10 text-red-300 rounded-xl px-4 py-3 text-[13px] mb-5">${esc(aiError)}</div>` : ''}
  <div class="grid sm:grid-cols-2 gap-3" role="radiogroup" aria-label="KI auswählen">${MODELS.map(x => `<div class="relative"><button role="radio" aria-checked="${pick === x.id}" onclick="pickedModel='${x.id}';renderSetup()" class="card w-full h-full p-4 text-left transition ${pick === x.id ? '!border-emerald-500 bg-emerald-500/10' : 'hover:border-bf-borderLight'}"><div class="flex items-center justify-between gap-2"><span class="font-semibold text-[15px]">${x.name}</span><span class="text-[11px] ${x.id === rec ? 'text-emerald-400 font-semibold' : 'text-bf-muted'}">${x.id === rec ? 'Empfohlen für deinen PC' : x.tag}</span></div><p class="text-[12.5px] text-bf-muted mt-1.5">${x.d}</p><div class="text-[12px] mt-3">${has(x.id) ? `<span class="text-emerald-400">${ready && S().model === x.id ? 'Wird benutzt' : 'Schon geladen'}</span>` : `${gbTxt(x.gb)} Download`}</div></button>${has(x.id) && S().model !== x.id ? `<button class="absolute bottom-3 right-3 text-[12px] text-bf-muted hover:text-red-400 px-2" onclick="deleteModel('${x.id}')">Löschen</button>` : ''}</div>`).join('')}</div>
  ${extra.length ? `<div class="card px-4 py-1 mt-3">${extra.map((x, i) => `<div class="flex items-center justify-between py-2.5 text-[13px]"><span class="font-mono">${esc(x.name)}</span><button class="btn2" data-extra="${i}" ${S().model === x.name ? 'disabled' : ''}>${S().model === x.name ? 'Aktiv' : 'Verwenden'}</button></div>`).join('')}</div>` : ''}
  <div class="text-center mt-7">${active ? `<button class="btn1 !text-[15px] !px-8 !py-3" onclick="navigate('home')">Los geht’s</button>` : `<button class="btn1 !text-[15px] !px-8 !py-3" onclick="${has(pick) ? `useAi('${pick}')` : `setupAi('${pick}')`}">${has(pick) ? `${modelName(pick)} benutzen` : ollama.ok ? `${modelName(pick)} herunterladen` : 'Herunterladen und loslegen'}</button>`}
  ${m && !has(pick) ? `<p class="text-[12.5px] text-bf-muted mt-3">Download: ${gbTxt(m.gb + (ownAi() && !ai.installed ? ENGINE_GB : 0))}${ownAi() && !ai.installed ? ', inklusive KI-Programm Ollama' : ''}. Eine Pause ist jederzeit möglich.</p>` : ''}
  ${ready ? '' : '<button class="text-[12.5px] text-bf-muted underline mt-5" onclick="noAi()">Ohne KI weiter, nur mit festen Vorlagen</button>'}</div></div>`;
  el.querySelectorAll('[data-extra]').forEach(b => b.onclick = () => useAi(extra[b.dataset.extra].name));
}

// ---------------------------------------------------------------- Echter Testserver
let sv = { state:'off', text:'', pct:-1, lines:[], pid:null, bad:0, crashed:false }, svWait = [], svDraw = 0;
const svOn = () => sv.state !== 'off';
function serverPlan(p) {
  const s = SOFTWARE[p.sw], f = s.fam, v = p.ver, java = javaFor(p.sw, v);
  if (f === 'bukkit' && !s.own) { if (p.sw === 'Folia' || p.sw === 'Purpur') return { kind:p.sw.toLowerCase(), ver:v, java, name:`${p.sw} ${v}` }; return SOFTWARE.Paper.vs.includes(v) ? { kind:'paper', ver:v, java, name:`Paper ${v}`, note:p.sw === 'Paper' ? '' : `Getestet wird auf Paper ${v}. Bukkit-Plugins für ${p.sw} laufen dort normalerweise auch.` } : { error:`Für ${v} gibt es keinen Paper-Server zum Testen. Lege das Projekt für eine benachbarte Version an.` }; }
  if (f === 'fabric') return { kind:'fabric', ver:v, java, name:`Fabric ${v}`, mod:'Fabric Loader', note:p.sw === 'Quilt' ? 'Getestet wird auf einem Fabric-Server. Mods, die nur Quilt kennt, laufen dort nicht.' : '' };
  if (f === 'neoforge') return { kind:'neoforge', ver:v, loader:NEOFORGE[v], java, name:`NeoForge ${v}`, mod:'NeoForge ' + NEOFORGE[v] };
  if (f === 'forge') return { kind:'forge', ver:v, loader:FORGE[v], java, name:`Forge ${v}`, mod:'Forge ' + FORGE[v] };
  if (f === 'velocity') return { kind:'velocity', ver:v, java, name:`Velocity ${v}`, note:'Velocity ist ein Proxy. Du siehst hier, ob dein Plugin lädt. Zum Spielen braucht ein Proxy noch einen Minecraft-Server dahinter.' };
  if (f === 'datapack') return { kind:'vanilla', ver:v, java:javaFor('Spigot', v), name:`Minecraft ${v}` };
  return { error:`Für ${p.sw} gibt es in der App noch keinen Testserver. Das Projekt kannst du trotzdem bauen und auf deinem eigenen Server testen.` };
}
function hostSrv(m) {
  if (m.t === 'srvlog') { srvLine(m.line, m.kind); return; }
  const was = sv.state; Object.assign(sv, { state:m.state, text:m.text, pct:m.pct, crashed:m.crashed });
  if (m.state === 'on') { showToast('Der Testserver läuft'); if (ollama.ok && !run) api('/api/generate', { method:'POST', body:JSON.stringify({ model:S().model, keep_alive:0 }) }).catch(() => {}); }
  if (m.state === 'off') { svWait.splice(0).forEach(f => f()); if (m.crashed && page !== 'server') setBanner('error', m.text || 'Der Testserver wurde beendet.', [['Ansehen', () => { setBanner(); navigate('server'); }]]); }
  if (page === 'server') { if (was === m.state && $('srvState')) { $('srvState').textContent = srvText(); const b = $('srvBar'); if (b) { b.style.width = (m.pct < 0 ? 100 : m.pct) + '%'; b.classList.toggle('animate-soft-pulse', m.pct < 0); } } else renderServer(); }
}
function srvLine(line, kind = '') {
  sv.lines.push([new Date().toLocaleTimeString('de-DE'), line, kind]); if (sv.lines.length > 3000) sv.lines.splice(0, 1000);
  if (kind === 'err' && /Could not load|Error occurred|Exception|Caused by|Failed to load|error:/i.test(line)) { if (!sv.bad++ && page === 'server') setTimeout(() => page === 'server' && drawFix(), 400); }
  if (page === 'server' && !svDraw) svDraw = setTimeout(() => { svDraw = 0; drawSrv(); }, 120);
}
function drawSrv() {
  const b = $('srvOut'); if (!b) return; const end = b.scrollHeight - b.scrollTop - b.clientHeight < 60, col = { err:'text-red-400', ok:'text-emerald-400', warn:'text-amber-400', cmd:'text-cyan-400' };
  b.innerHTML = sv.lines.slice(-600).map(([t, m, k]) => `<div class="${col[k] || ''} break-words">${esc(m)}</div>`).join('') || '<div class="text-[#7C8592]">Hier erscheinen die Meldungen des Servers.</div>'; if (end) b.scrollTop = b.scrollHeight;
}
function drawFix() { const b = $('srvFix'); if (b) b.innerHTML = sv.bad ? `<div class="border border-red-500/30 bg-red-500/10 text-red-300 rounded-xl px-4 py-3 text-[13px] mb-4 flex items-center justify-between gap-4"><span>Der Server meldet einen Fehler.</span><span class="flex gap-2 shrink-0"><button class="btn2" onclick="srvToDebug()">Erklären</button><button class="btn1" onclick="fixFromServer()">Mit KI beheben</button></span></div>` : ''; }
const srvText = () => sv.state === 'on' ? (P() && serverPlan(P()).kind === 'velocity' ? 'Läuft' : 'Läuft, du kannst beitreten') : sv.state === 'off' ? (sv.crashed ? sv.text : 'Gestoppt') : sv.text;
const srvAddr = () => 'localhost' + (S().srvPort === 25565 ? '' : ':' + S().srvPort);
const stopWait = () => new Promise(r => { if (!svOn()) return r(); svWait.push(r); HOST.postMessage({ t:'srv-stop' }); });
function stopServer() { if (HOST && svOn()) HOST.postMessage({ t:'srv-stop' }); }
async function testPlugin() {
  const p = P(); if (!p) return navigate('home'); navigate('server'); if (!HOST) return; const plan = serverPlan(p); if (plan.error || run) { if (run) showToast('Bitte warte, bis der laufende Vorgang fertig ist', 'info'); return; }
  if (plan.kind !== 'velocity' && !S().eula) {
    if (!await dialog({ title:'Minecraft-EULA', body:`<p>Der Testserver ist ein echter Minecraft-Server. Er darf nur starten, wenn du der Endnutzer-Lizenz von Minecraft zustimmst. Du findest sie unter <a class="text-cyan-400 underline" href="https://www.minecraft.net/eula" target="_blank" rel="noopener noreferrer">minecraft.net/eula</a>.</p><p class="mt-3">Der Server läuft nur auf deinem PC. Plugins sind echte Programme und haben dort dieselben Rechte wie du. Teste deshalb nur Code, dem du vertraust.</p>`, ok:'Ich habe sie gelesen und stimme zu' })) return; S().eula = true; save(true);
  }
  return withRun('Testserver wird vorbereitet', async r => {
    if (svOn()) await stopWait(); Object.assign(sv, { lines:[], bad:0, crashed:false, pid:p.id, state:'work', text:'Dein Projekt wird gebaut', pct:-1 }); renderServer();
    const abort = () => { sv.state = 'off'; sv.text = ''; if (page === 'server') renderServer(); };
    try { if (!await buildCore(r)) { abort(); sv.crashed = true; sv.text = 'Das Projekt ließ sich nicht bauen. Der Testserver wurde nicht gestartet.'; if (page === 'server') renderServer(); return; } } catch (e) { abort(); throw e; }
    setBanner(); HOST.postMessage({ t:'srv-start', id:p.id, name:p.name, kind:plan.kind, ver:plan.ver, loader:plan.loader || '', java:plan.java, port:S().srvPort, ram:S().srvRam, online:S().srvOnline, flat:S().srvFlat, eula:S().eula, files:plan.kind === 'vanilla' ? p.files : {} });
  });
}
function srvCommand(v) { v = v.replace(/^\//, '').trim(); if (!v || sv.state !== 'on') return; srvLine('> ' + v, 'cmd'); HOST.postMessage({ t:'srv-cmd', text:v }); }
async function srvOp() { const n = await ask('Operator werden', S().mcName, 'Dein Minecraft-Name. Danach darfst du auf dem Testserver alle Befehle benutzen.'); if (!n) return; if (!/^\w{3,16}$/.test(n)) return showToast('Das ist kein gültiger Minecraft-Name', 'error'); S().mcName = n; save(); srvCommand('op ' + n); }
async function srvReset() { const p = P(); if (svOn()) return showToast('Stoppe zuerst den Server', 'info'); if (await confirmDel('Testwelt löschen?', 'Die Welt dieses Testservers wird gelöscht. Dein Projekt bleibt erhalten.')) HOST.postMessage({ t:'srv-reset', id:p.id }); }
const srvProblem = () => { const l = sv.lines.map(x => x[1]), i = sv.lines.findIndex(x => x[2] === 'err'); return l.slice(Math.max(0, i - 5), i < 0 ? undefined : i + 90).join('\n').slice(0, 11000); };
function srvToDebug() { if (!sv.lines.length) return showToast('Noch keine Meldungen vorhanden', 'info'); debugLog = srvProblem(); debugResult = analyzeLog(debugLog); navigate('debug'); }
function fixFromServer() {
  if (run) return showToast('Bitte warte, bis der laufende Vorgang fertig ist', 'info'); if (sv.pid !== db.current && !openProject(sv.pid)) return;
  attachments = [{ name:'testserver.log', type:'text', content:srvProblem() }]; navigate('workspace'); renderAttachments(); $('wsChatInput').value = 'Beim Test auf dem Server gab es einen Fehler. Finde im Log die Ursache und behebe sie.'; sendChatMessage();
}
function renderServer() {
  const p = P(); if (!p) return $('page-server').innerHTML = noProject('Testserver'); const plan = serverPlan(p), other = svOn() && sv.pid !== p.id, busy = sv.state === 'work' || sv.state === 'stop';
  const head = `<div class="flex flex-wrap items-center justify-between gap-3 mb-5"><div><h1 class="h1">Testserver</h1><p class="sub">${esc(p.name)}${plan.name ? ' auf ' + esc(plan.name) : ''}</p></div>`;
  if (!HOST || plan.error) return $('page-server').innerHTML = `<div class="max-w-4xl mx-auto">${head}</div><div class="card p-6 text-[13.5px]"><p>${esc(plan.error || 'Der echte Testserver läuft nur in der Windows-App „BlockForge AI.exe“. Hier im Browser kannst du die Dateien für deinen eigenen Server herunterladen.')}</p><div class="flex gap-2 mt-4"><button class="btn2" onclick="download('server.properties',serverProps())">server.properties laden</button><button class="btn2" onclick="download('start.bat',startBat())">start.bat laden</button></div></div></div>`;
  const cmds = ymlCommands(p), dot = { on:'bg-emerald-400', off:sv.crashed ? 'bg-red-400' : 'bg-[#4B5563]', work:'bg-cyan-400 animate-soft-pulse', stop:'bg-amber-400 animate-soft-pulse' }[sv.state];
  $('page-server').innerHTML = `<div class="max-w-5xl mx-auto">${head}<div class="flex gap-2">${svOn() ? `<button class="btnDanger !text-[13.5px] !px-5 !py-2.5" ${sv.state === 'stop' ? 'disabled' : ''} onclick="run?stopRun():stopServer()">Stoppen</button>` : ''}${sv.state === 'on' || !svOn() ? `<button class="btn1 !text-[13.5px] !px-5 !py-2.5" onclick="testPlugin()">${svOn() ? 'Neu bauen und neu starten' : 'Plugin testen'}</button>` : ''}</div></div>
  <div class="card p-4 mb-4"><div class="flex items-center gap-2.5 text-[14px]"><span class="w-2.5 h-2.5 rounded-full shrink-0 ${dot}"></span><b id="srvState" aria-live="polite">${esc(srvText())}</b></div>${busy ? `<div class="h-2 bg-bf-bg rounded-full overflow-hidden mt-3"><div id="srvBar" class="h-full accent-gradient ${sv.pct < 0 ? 'animate-soft-pulse' : ''}" style="width:${sv.pct < 0 ? 100 : sv.pct}%"></div></div>` : ''}${other ? '<p class="text-[12.5px] text-amber-300 mt-2">Der Server läuft gerade für ein anderes Projekt. „Neu bauen und neu starten“ wechselt zu diesem Projekt.</p>' : ''}${!svOn() && !sv.crashed ? `<p class="text-[12.5px] text-bf-muted mt-2">Ein Klick auf „Plugin testen“ baut dein Projekt, lädt beim ersten Mal den echten Server und startet ihn mit deinem Plugin.${plan.note ? ' ' + esc(plan.note) : ''}</p>` : plan.note ? `<p class="text-[12.5px] text-bf-muted mt-2">${esc(plan.note)}</p>` : ''}</div>
  <div id="srvFix"></div>
  ${sv.state === 'on' && plan.kind !== 'velocity' && !other ? `<div class="card p-4 mb-4 border-emerald-500/40"><div class="font-semibold text-[14px] mb-2">So trittst du bei</div><ol class="text-[13px] text-bf-muted list-decimal ml-5 space-y-1"><li>Starte Minecraft Java ${esc(plan.ver)}${plan.mod ? ` mit ${esc(plan.mod)}. Lege deine JAR auch in den Ordner „mods“ von deinem Spiel, wenn sie Blöcke, Items oder Menüs enthält` : ''}</li><li>Klicke auf „Mehrspieler“ und dann auf „Direkte Verbindung“</li><li>Gib diese Adresse ein: <button class="font-mono text-emerald-300 bg-bf-bg border border-bf-border rounded px-2 py-0.5" onclick="copyText('${srvAddr()}','Adresse kopiert')" title="Kopieren">${srvAddr()}</button></li></ol></div>` : ''}
  <div id="srvOut" class="h-80 bg-[#0C0E12] border border-bf-border rounded-t-xl p-4 font-mono text-[12px] leading-5 overflow-y-auto text-bf-muted"></div>
  <form id="srvForm" class="flex border border-t-0 border-bf-border rounded-b-xl overflow-hidden mb-4"><input id="srvCmd" class="flex-1 bg-bf-surface px-4 py-2.5 font-mono text-[12.5px] outline-none" placeholder="${sv.state === 'on' ? 'Befehl an den Server, zum Beispiel: help' : 'Befehle gehen, sobald der Server läuft'}" aria-label="Serverbefehl" ${sv.state === 'on' ? '' : 'disabled'} autocomplete="off" maxlength="500"><button class="px-4 bg-bf-surface text-emerald-400 text-[12.5px]">Senden</button></form>
  <div class="flex flex-wrap gap-2 mb-4">${sv.state === 'on' && plan.kind !== 'velocity' ? `<button class="btn2" onclick="srvOp()">Mich zum Operator machen</button>${['paper','purpur','folia'].includes(plan.kind) ? `<button class="btn2" onclick="srvCommand('plugins')">Geladene Plugins</button>` : ''}` : ''}<button class="btn2" onclick="HOST.postMessage({t:'srv-folder',id:db.current})">Serverordner öffnen</button>${plan.kind !== 'velocity' ? '<button class="btn2" onclick="srvReset()">Testwelt löschen</button>' : ''}<button class="btn2" onclick="copyText(sv.lines.map(l=>l[1]).join('\\n'))">Meldungen kopieren</button></div>
  ${cmds.length ? `<div class="card p-4"><div class="text-[13px] font-semibold mb-2">Befehle in deinem Plugin, zum Ausprobieren im Spiel</div>${cmds.map(c => `<div class="text-[12.5px] py-1"><code class="font-mono text-cyan-400">/${esc(c.name)}</code> <span class="text-bf-muted">${esc(c.desc)}</span></div>`).join('')}</div>` : ''}</div>`;
  drawSrv(); drawFix(); $('srvOut').scrollTop = 1e6; $('srvForm').onsubmit = e => { e.preventDefault(); const i = $('srvCmd'); srvCommand(i.value); i.value = ''; };
}
const serverProps = () => `# Erstellt mit BlockForge AI\nserver-port=${S().srvPort}\nserver-ip=127.0.0.1\nonline-mode=${S().srvOnline}\nmotd=BlockForge Testserver\nmax-players=5\n`;
const startBat = () => `@echo off\r\nrem Lege die Server-Datei als server.jar in diesen Ordner.\r\nrem Die Minecraft-EULA musst du selbst lesen und in eula.txt akzeptieren.\r\njava -Xms1G -Xmx${S().srvRam}G -jar server.jar nogui\r\npause\r\n`;

// ---------------------------------------------------------------- Anleitung
let guideOpen = 0;
function renderGuide() {
  const ready = ollama.ok && S().aiMode === 'ollama', built = db.projects.some(p => p.history.length > 1), p = P();
  const steps = [
    ['KI auswählen und herunterladen', ready, `Öffne „KI einrichten“ und klicke auf <b>Herunterladen und loslegen</b>. Empfohlen ist die KI, die am besten zu deiner Grafikkarte passt. Je nach Internet dauert das einige Minuten bis über eine Stunde. Danach schaltet sie sich von selbst ein, auch bei jedem neuen Start.`, ['KI einrichten', `navigate('setup')`]],
    ['Projekt starten', db.projects.length > 0, `Schreibe auf der Startseite einfach, was du haben willst, zum Beispiel: <i>„Ein Plugin für Paper 26.3, das Spielern jeden Tag eine Belohnung gibt.“</i> Oder klicke auf „Neu“ und wähle Software und Version selbst.<br><br><b>Welche Software?</b> Für Plugins nimm Paper. Für Mods nimm Fabric oder NeoForge. Die Version muss zu deinem Minecraft passen.`, ['Neues Projekt', `navigate('new-project')`]],
    ['Mit der KI bauen', built, `Beschreibe im Chat einen Wunsch nach dem anderen. Kleine Schritte klappen besser als eine lange Liste. Mit dem Plus-Knopf oder Strg+V fügst du Bilder, Logs und Dateien hinzu. Die KI prüft ihren Code selbst. Gefällt dir etwas nicht, stellst du unter „Verlauf“ einen alten Stand wieder her.`, p ? ['Zum Chat', `navigate('workspace')`] : null],
    ['Plugin testen', false, `Klicke oben rechts auf <b>Testen</b>. BlockForge baut die JAR, lädt einen echten Minecraft-Server und startet ihn mit deinem Plugin. Beim ersten Mal dauert das einige Minuten, danach geht es schneller.<br><br>Steht dort „Läuft“, starte Minecraft in derselben Version, klicke auf <b>Mehrspieler</b> und <b>Direkte Verbindung</b> und gib <code class="font-mono text-emerald-300">${srvAddr()}</code> ein. Der Server ist nur auf deinem PC erreichbar.`, p ? ['Zum Testserver', `navigate('server')`] : null],
    ['Fehler beheben', false, `Meldet der Testserver einen Fehler, erscheint <b>Mit KI beheben</b>. Ein Klick schickt der KI das Log. Danach klickst du auf <b>Neu bauen und neu starten</b>. Fehler von einem anderen Server kannst du unter „Fehler“ einfügen.`, p ? ['Zur Fehlerhilfe', `navigate('debug')`] : null],
    ['Auf deinen eigenen Server bringen', false, `Fertige JARs liegen in <b>Dokumente › BlockForge AI</b>. Kopiere die Datei auf deinem Server in den Ordner <b>plugins</b>, bei Mods in den Ordner <b>mods</b>. Starte den Server danach neu. Mache vorher eine Sicherung.`, HOST ? ['Ordner öffnen', `HOST.postMessage({t:'folder'})`] : null]
  ];
  const faq = [
    ['Windows zeigt „Der Computer wurde durch Windows geschützt“', 'Das passiert bei neuen Programmen ohne gekaufte Signatur. Hast du die App von der richtigen Stelle, klicke auf „Weitere Informationen“ und dann auf „Trotzdem ausführen“.'],
    ['Muss ich etwas installieren?', 'Nein. Du startest nur „BlockForge AI.exe“. KI, Java und Server lädt die App selbst, wenn du sie brauchst.'],
    ['Was braucht mein PC?', 'Windows 10 (22H2) oder Windows 11, 16 GB Arbeitsspeicher und etwa 25 GB freien Platz. Empfohlen ist eine Grafikkarte ab AMD Radeon RX 7600 mit 8 GB. Schwächere PCs nehmen Qwen 4B oder 2B.'],
    ['Die KI ist langsam', 'Schließe Spiele und andere Programme, die die Grafikkarte nutzen. Wähle sonst unter „KI“ ein kleineres Modell oder in den Einstellungen das Profil „Sparsam“.'],
    ['Die KI macht Fehler', 'Das ist normal, sie läuft klein auf deinem PC. Teile Wünsche in kleinere Schritte auf und teste nach jedem Schritt.'],
    ['Ich komme nicht auf den Testserver', 'Prüfe, ob dein Minecraft genau dieselbe Version hat wie dein Projekt. Für Mods brauchst du auch im Spiel den passenden Mod-Loader.'],
    ['Kostet das etwas? Wo liegen meine Daten?', 'Die KI läuft auf deinem PC und kostet nur Strom. Projekte und Chats bleiben bei dir. Internet braucht die App nur zum Herunterladen.'],
    ['Wie lösche ich alles wieder?', 'KI: Einstellungen › Lokale KI › KI entfernen. Projekte: Einstellungen › Datenschutz › Alles löschen. Den Rest findest du im Ordner %LOCALAPPDATA%\\BlockForgeAI.']
  ];
  $('page-guide').innerHTML = `<div class="max-w-3xl mx-auto"><h1 class="h1">Anleitung</h1><p class="sub mb-6">In sechs Schritten von der Idee zum fertigen Plugin.</p><div class="space-y-3">${steps.map(([t, done, d, b], i) => `<details class="card" ${i === guideOpen ? 'open' : ''}><summary class="flex items-center gap-3 p-4 cursor-pointer list-none" onclick="guideOpen=${i}"><span class="w-7 h-7 rounded-full flex items-center justify-center text-[12.5px] font-bold shrink-0 ${done ? 'bg-emerald-500/20 text-emerald-400' : 'bg-bf-bg border border-bf-border'}">${done ? '✓' : i + 1}</span><span class="font-semibold text-[14.5px]">${t}</span></summary><div class="px-4 pb-4 pl-14 text-[13.5px] text-bf-muted leading-relaxed">${d}${b ? `<div class="mt-3"><button class="btn2" onclick="${b[1]}">${b[0]}</button></div>` : ''}</div></details>`).join('')}</div>
  <h2 class="text-[17px] font-semibold mt-9 mb-3">Häufige Fragen</h2><div class="card px-5">${faq.map(([q, a]) => `<details class="border-b border-bf-border last:border-0"><summary class="py-3.5 cursor-pointer text-[13.5px] font-medium">${q}</summary><p class="text-[13px] text-bf-muted pb-4 leading-relaxed">${a}</p></details>`).join('')}</div><div class="h-8"></div></div>`;
}
