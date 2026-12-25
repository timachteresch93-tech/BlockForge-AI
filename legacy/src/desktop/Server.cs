// Echter Minecraft-Testserver: lädt die Server-Software, legt das Plugin hinein und startet sie nur für diesen PC.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

sealed class McServer
{
    static readonly string Dir = Path.Combine(Program.Root, "servers");
    static readonly string Cache = Path.Combine(Dir, "downloads");
    readonly Action<Dictionary<string, object>> send;
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    CancellationTokenSource cancel;
    Process process;
    string state = "off", kind = "";
    bool stopping;

    public McServer(Action<Dictionary<string, object>> send) { this.send = send; }
    public bool Running { get { return process != null || cancel != null; } }

    void State(string s, string text, int pct, bool crashed)
    {
        state = s;
        send(new Dictionary<string, object> { { "t", "srv" }, { "state", s }, { "text", text }, { "pct", pct }, { "crashed", crashed } });
    }
    void Line(string line, string level) { send(new Dictionary<string, object> { { "t", "srvlog" }, { "line", line }, { "kind", level } }); }

    static string Folder(string id)
    {
        if (!Regex.IsMatch(id, "^[a-z0-9]{4,40}$")) throw new InvalidDataException("Ungültige Projekt-ID");
        return Path.Combine(Dir, id);
    }

    public async void Start(Dictionary<string, object> m, string jar)
    {
        if (Running) return;
        var c = cancel = new CancellationTokenSource(); stopping = false;
        State("work", "Testserver wird vorbereitet", -1, false);
        string error = null;
        try { await Task.Run(delegate { Prepare(m, jar, c.Token); }); }
        catch (Exception ex) { error = c.IsCancellationRequested ? "" : ex.GetBaseException().Message; }
        cancel = null; c.Dispose();
        if (error != null) { if (error != "") Line(error, "err"); State("off", error, 0, error != ""); }
    }

    void Prepare(Dictionary<string, object> m, string jar, CancellationToken ct)
    {
        Report report = delegate(string text, int pct) { State("work", text, pct, false); };
        string dir = Folder(Convert.ToString(m["id"])), ver = Convert.ToString(m["ver"]), loader = Convert.ToString(m["loader"]);
        kind = Convert.ToString(m["kind"]);
        if (!Regex.IsMatch(ver, "^[0-9A-Za-z.-]{1,30}$") || !Regex.IsMatch(loader, "^[0-9A-Za-z.-]{0,40}$")) throw new InvalidDataException("Ungültige Version");
        int port = Convert.ToInt32(m["port"]), ram = Math.Max(1, Math.Min(32, Convert.ToInt32(m["ram"])));
        bool online = Convert.ToBoolean(m["online"]);
        if (kind != "vanilla" && (jar == null || !File.Exists(jar))) throw new Exception("Es gibt noch keine fertige JAR. Baue das Projekt zuerst.");
        if (Pc.Free < 3L << 30) throw new Exception("Auf deinem Laufwerk sind weniger als 3 GB frei.");
        CheckPort(port);
        Directory.CreateDirectory(dir);

        string java = Tools.Java(Convert.ToInt32(m["java"]), report, ct);
        string launch = Software(dir, ver, loader, java, report, ct);
        if (kind != "velocity" && !Convert.ToBoolean(m["eula"])) throw new Exception("Ohne Zustimmung zur Minecraft-EULA darf der Server nicht starten.");

        if (kind == "vanilla")
        {
            string name = Regex.Replace(Convert.ToString(m["name"]).ToLowerInvariant(), "[^a-z0-9]", ""); if (name == "") name = "projekt";
            string packs = Path.Combine(dir, "world", "datapacks", name);
            if (Directory.Exists(packs)) Directory.Delete(packs, true);
            Directory.CreateDirectory(packs); Tools.WriteFiles(packs, (Dictionary<string, object>)m["files"]);
        }
        else
        {
            string into = Path.Combine(dir, kind == "fabric" || kind == "forge" || kind == "neoforge" ? "mods" : "plugins"), note = Path.Combine(dir, "blockforge-jar.txt");
            Directory.CreateDirectory(into);
            if (File.Exists(note)) { string old = Path.Combine(into, Path.GetFileName(File.ReadAllText(note))); if (File.Exists(old)) File.Delete(old); }
            File.Copy(jar, Path.Combine(into, Path.GetFileName(jar)), true); File.WriteAllText(note, Path.GetFileName(jar));
            if (Path.GetFileName(into) == "plugins")
            {
                // Statistik-Dienst bStats der Server-Software ausschalten
                string stats = Path.Combine(into, "bStats", kind == "velocity" ? "config.txt" : "config.yml"), id = Guid.NewGuid().ToString();
                if (!File.Exists(stats)) { Directory.CreateDirectory(Path.GetDirectoryName(stats)); File.WriteAllText(stats, kind == "velocity" ? "enabled=false\nserver-uuid=" + id + "\nlog-errors=false\nlog-sent-data=false\nlog-response-status-text=false\n" : "enabled: false\nserverUuid: " + id + "\nlogFailedRequests: false\nlogSentData: false\nlogResponseStatusText: false\n", new UTF8Encoding(false)); }
            }
            Line(Path.GetFileName(jar) + " liegt im Ordner „" + Path.GetFileName(into) + "“", "ok");
        }

        if (kind == "velocity")
        {
            string toml = Path.Combine(dir, "velocity.toml");
            string text = File.Exists(toml) ? File.ReadAllText(toml) : "config-version = \"2.7\"\nbind = \"\"\nonline-mode = true\n\n[servers]\ntry = []\n\n[forced-hosts]\n";
            text = Regex.Replace(text, "(?m)^bind = .*$", "bind = \"127.0.0.1:" + port + "\""); text = Regex.Replace(text, "(?m)^online-mode = .*$", "online-mode = " + (online ? "true" : "false"));
            File.WriteAllText(toml, text, new UTF8Encoding(false));
        }
        else
        {
            File.WriteAllText(Path.Combine(dir, "eula.txt"), "# In BlockForge AI bestätigt am " + DateTime.Now.ToString("yyyy-MM-dd HH:mm") + "\neula=true\n", new UTF8Encoding(false));
            var set = new Dictionary<string, string> { { "server-port", port.ToString() }, { "server-ip", "127.0.0.1" }, { "online-mode", online ? "true" : "false" }, { "enable-rcon", "false" }, { "enable-query", "false" } };
            string props = Path.Combine(dir, "server.properties");
            if (!File.Exists(props))
            {
                set["motd"] = "BlockForge Testserver"; set["max-players"] = "5"; set["gamemode"] = "creative"; set["difficulty"] = "peaceful"; set["spawn-protection"] = "0"; set["view-distance"] = "8"; set["simulation-distance"] = "6"; set["allow-flight"] = "true";
                if (Convert.ToBoolean(m["flat"])) set["level-type"] = "minecraft\\:flat";
            }
            List<string> lines = (File.Exists(props) ? File.ReadAllLines(props) : new string[0]).Where(l => !set.ContainsKey(l.Split('=')[0].Trim())).ToList();
            lines.AddRange(set.Select(kv => kv.Key + "=" + kv.Value));
            File.WriteAllLines(props, lines, new UTF8Encoding(false));
        }
        ct.ThrowIfCancellationRequested();
        Run(java, "-Xms512M -Xmx" + ram + "G -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -Dsun.stdout.encoding=UTF-8 -Dsun.stderr.encoding=UTF-8 -Dstdin.encoding=UTF-8 -Duser.language=en -Dterminal.jline=false -Dterminal.ansi=false \"-DbundlerRepoDir=" + Path.Combine(Cache, "bundler") + "\" " + launch + (kind == "velocity" ? "" : " nogui"), dir);
    }

    static void CheckPort(int port)
    {
        var l = new TcpListener(IPAddress.Loopback, port) { ExclusiveAddressUse = true };
        try { l.Start(); l.Stop(); }
        catch (SocketException) { throw new Exception("Port " + port + " wird schon benutzt, meist von einem anderen Minecraft-Server. Beende ihn oder ändere den Port unter Einstellungen > Testserver."); }
    }

    Dictionary<string, object> Get(string url, CancellationToken ct) { return json.Deserialize<Dictionary<string, object>>(Net.Text(url, ct)); }

    // Lädt die passende Server-Software und liefert die Startparameter für Java.
    string Software(string dir, string ver, string loader, string java, Report report, CancellationToken ct)
    {
        report("Passende Server-Version wird gesucht", -1);
        Directory.CreateDirectory(Path.Combine(Cache, "bundler"));
        string jar;
        switch (kind)
        {
            case "paper": case "folia": case "velocity":
            {
                var d = (Dictionary<string, object>)((Dictionary<string, object>)Get("https://fill.papermc.io/v3/projects/" + kind + "/versions/" + ver + "/builds/latest", ct)["downloads"])["server:default"];
                jar = Load(Convert.ToString(d["name"]), Convert.ToString(d["url"]), Convert.ToString(((Dictionary<string, object>)d["checksums"])["sha256"]), report, ct);
                break;
            }
            case "purpur":
            {
                Dictionary<string, object> d = Get("https://api.purpurmc.org/v2/purpur/" + ver + "/latest", ct); string build = Convert.ToString(d["build"]);
                jar = Load("purpur-" + ver + "-" + build + ".jar", "https://api.purpurmc.org/v2/purpur/" + ver + "/" + build + "/download", Convert.ToString(d["md5"]), report, ct);
                break;
            }
            case "vanilla":
            {
                var all = (System.Collections.IEnumerable)Get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", ct)["versions"];
                var v = all.Cast<Dictionary<string, object>>().FirstOrDefault(x => Convert.ToString(x["id"]) == ver); if (v == null) throw new Exception("Minecraft " + ver + " wurde nicht gefunden.");
                var d = (Dictionary<string, object>)((Dictionary<string, object>)Get(Convert.ToString(v["url"]), ct)["downloads"])["server"];
                jar = Load("minecraft-" + ver + ".jar", Convert.ToString(d["url"]), Convert.ToString(d["sha1"]), report, ct);
                break;
            }
            case "fabric":
            {
                jar = Path.Combine(dir, "fabric-server.jar");
                if (!File.Exists(jar)) Net.Download("Fabric-Server " + ver, "https://meta.fabricmc.net/v2/versions/loader/" + ver + "/0.20.1/2.0.1/server/jar", null, jar, report, ct);
                string mods = Path.Combine(dir, "mods"); Directory.CreateDirectory(mods);
                if (Directory.GetFiles(mods, "fabric-api-*.jar").Length == 0)
                {
                    object[] list = json.Deserialize<object[]>(Net.Text("https://api.modrinth.com/v2/project/fabric-api/version?loaders=%5B%22fabric%22%5D&game_versions=%5B%22" + ver + "%22%5D", ct));
                    if (list.Length == 0) Line("Für " + ver + " gibt es noch keine Fabric API. Mods, die sie brauchen, laden nicht.", "warn");
                    else
                    {
                        var f = ((System.Collections.IEnumerable)((Dictionary<string, object>)list[0])["files"]).Cast<Dictionary<string, object>>().First(); string name = Path.GetFileName(Convert.ToString(f["filename"]));
                        Net.Download("Fabric API", Convert.ToString(f["url"]), Convert.ToString(((Dictionary<string, object>)f["hashes"])["sha512"]), Path.Combine(mods, name), report, ct);
                    }
                }
                break;
            }
            case "forge": case "neoforge": return Installer(dir, ver, loader, java, report, ct);
            default: throw new Exception("Für diese Software gibt es keinen Testserver.");
        }
        return "-jar \"" + jar + "\"";
    }

    string Load(string name, string url, string hash, Report report, CancellationToken ct)
    {
        string file = Path.Combine(Cache, Path.GetFileName(name));
        if (!File.Exists(file)) Net.Download(Path.GetFileNameWithoutExtension(name), url, hash, file, report, ct);
        return file;
    }

    string Installer(string dir, string ver, string loader, string java, Report report, CancellationToken ct)
    {
        string v = kind == "forge" ? ver + "-" + loader : loader;
        string stamp = Path.Combine(dir, "installiert-" + v + ".txt");
        if (!File.Exists(stamp))
        {
            string url = (kind == "forge" ? "https://maven.minecraftforge.net/net/minecraftforge/forge/" : "https://maven.neoforged.net/releases/net/neoforged/neoforge/") + v + "/" + kind + "-" + v + "-installer.jar";
            string jar = Load(kind + "-" + v + "-installer.jar", url, Net.Text(url + ".sha256", ct).Trim(), report, ct);
            report("Server wird einmalig eingerichtet, das kann einige Minuten dauern", -1);
            using (var p = new Process { StartInfo = Tools.Hidden(java, "-Duser.language=en -jar \"" + jar + "\" --installServer \"" + dir + "\"", dir) })
            {
                p.OutputDataReceived += delegate(object s, DataReceivedEventArgs e) { if (!string.IsNullOrWhiteSpace(e.Data)) Line(e.Data, ""); };
                p.ErrorDataReceived += delegate(object s, DataReceivedEventArgs e) { if (!string.IsNullOrWhiteSpace(e.Data)) Line(e.Data, ""); };
                p.Start(); ChildJob.Add(p); p.StandardInput.Close(); p.BeginOutputReadLine(); p.BeginErrorReadLine();
                using (ct.Register(delegate { Tools.KillTree(p); })) p.WaitForExit();
                ct.ThrowIfCancellationRequested();
                if (p.ExitCode != 0) throw new Exception("Die Einrichtung des Servers ist fehlgeschlagen. Prüfe deine Internetverbindung und starte erneut.");
            }
            File.WriteAllText(stamp, "");
        }
        string libs = Path.Combine(dir, "libraries"), args = !Directory.Exists(libs) ? null : Directory.GetFiles(libs, "win_args.txt", SearchOption.AllDirectories).FirstOrDefault(f => f.Contains("\\" + v + "\\"));
        if (args != null) return "@\"" + args.Substring(dir.Length + 1).Replace('\\', '/') + "\"";
        string shim = Directory.GetFiles(dir, "*.jar").FirstOrDefault(f => Regex.IsMatch(Path.GetFileName(f), "^(neo)?forge-.*(shim|universal|server)?\\.jar$") && !f.EndsWith("installer.jar", StringComparison.Ordinal));
        if (shim == null) throw new Exception("Die Startdatei des Servers fehlt.");
        return "-jar \"" + shim + "\"";
    }

    void Run(string java, string args, string dir)
    {
        var p = new Process { StartInfo = Tools.Hidden(java, args, dir), EnableRaisingEvents = true };
        bool ready = false;
        DataReceivedEventHandler read = delegate(object s, DataReceivedEventArgs e)
        {
            if (string.IsNullOrWhiteSpace(e.Data)) return;
            string line = Regex.Replace(e.Data, "\x1B\\[[0-9;?]*[A-Za-z]|\r", "").TrimEnd();
            Line(line, Regex.IsMatch(line, "\\b(ERROR|FATAL|SEVERE)\\b|^\\s+at |^Caused by|Exception") ? "err" : Regex.IsMatch(line, "\\bWARN(ING)?\\b") ? "warn" : "");
            if (!ready && Regex.IsMatch(line, "\\bDone \\(")) { ready = true; State("on", "", 100, false); }
        };
        p.OutputDataReceived += read; p.ErrorDataReceived += read;
        p.Exited += delegate
        {
            p.WaitForExit(); int code = p.ExitCode; process = null;
            State("off", stopping ? "" : ready && code == 0 ? "" : "Der Server hat sich unerwartet beendet (Code " + code + ").", 0, !stopping && !(ready && code == 0));
        };
        process = p; State("work", kind == "velocity" ? "Server startet" : "Server startet, die Welt wird vorbereitet", -1, false);
        try { p.Start(); } catch (Exception) { process = null; throw; }
        ChildJob.Add(p); p.BeginOutputReadLine(); p.BeginErrorReadLine();
    }

    public void Command(string text)
    {
        Process p = process; text = Regex.Replace(text, "[\r\n]", " ").Trim(); if (p == null || text == "" || text.Length > 500) return;
        byte[] b = new UTF8Encoding(false).GetBytes(text + "\n");
        try { p.StandardInput.BaseStream.Write(b, 0, b.Length); p.StandardInput.BaseStream.Flush(); } catch (IOException) { } catch (InvalidOperationException) { }
    }

    public void Stop()
    {
        CancellationTokenSource c = cancel; if (c != null) c.Cancel();
        Process p = process; if (p == null || stopping) return;
        stopping = true; State("stop", "Server wird gestoppt", -1, false); Command(kind == "velocity" ? "shutdown" : "stop");
        Task.Run(delegate { try { if (!p.WaitForExit(25000)) Tools.KillTree(p); } catch (InvalidOperationException) { } });
    }

    public void StopAndWait()
    {
        Process p = process; Stop();
        try { if (p != null && !p.WaitForExit(12000)) Tools.KillTree(p); } catch (InvalidOperationException) { }
    }

    public void OpenFolder(string id) { string d = Folder(id); Directory.CreateDirectory(d); Process.Start("explorer.exe", "\"" + d + "\""); }

    // Löscht nur die Spielwelt des Testservers.
    public void ResetWorld(string id)
    {
        if (Running) throw new Exception("Stoppe zuerst den Server.");
        foreach (string w in new[] { "world", "world_nether", "world_the_end" }) { string d = Path.Combine(Folder(id), w); if (Directory.Exists(d)) Directory.Delete(d, true); }
        Line("Die Testwelt wurde gelöscht. Beim nächsten Start entsteht eine neue.", "ok");
    }

    public void Delete(string id) { string d = Folder(id); if (!Running && Directory.Exists(d)) Directory.Delete(d, true); }
    public void DeleteAll() { if (!Running && Directory.Exists(Dir)) Directory.Delete(Dir, true); }
}
