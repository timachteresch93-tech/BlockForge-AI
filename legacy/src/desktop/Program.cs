// BlockForge AI – Windows-Hülle: zeigt die Oberfläche in WebView2 und baut JARs mit Gradle.
// Bewusst in C# 5 geschrieben, damit der in Windows enthaltene Compiler genügt.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("BlockForge AI")]
[assembly: AssemblyProduct("BlockForge AI")]
[assembly: AssemblyCompany("TimGHG64")]
[assembly: AssemblyDescription("Minecraft Mods & Plugins")]
[assembly: AssemblyVersion("0.4.0.0")]
[assembly: AssemblyFileVersion("0.4.0.0")]

static class Program
{
    internal static readonly string Root = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BlockForgeAI");

    [STAThread]
    static void Main()
    {
        AppDomain.CurrentDomain.AssemblyResolve += delegate(object s, ResolveEventArgs e)
        {
            string name = new AssemblyName(e.Name).Name + ".dll";
            return name.StartsWith("Microsoft.Web.WebView2", StringComparison.Ordinal) && HasResource(name) ? Assembly.Load(Resource(name)) : null;
        };
        bool first;
        using (var mutex = new Mutex(true, "BlockForgeAI.SingleInstance", out first))
        {
            if (!first) { MessageBox.Show("BlockForge AI ist bereits geöffnet.", "BlockForge AI"); return; }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Run();
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run() { Application.Run(new MainForm()); }

    static bool HasResource(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceInfo(name) != null; }

    internal static byte[] Resource(string name)
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); }
    }
}

sealed class MainForm : Form
{
    // Wird im Programm selbst beantwortet, es läuft kein Webserver. localhost ist nötig, damit Ollama die Oberfläche akzeptiert.
    const string Origin = "http://localhost:8787";
    readonly WebView2 view = new WebView2();
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    readonly byte[] page = Program.Resource("app.html");
    readonly Builder builder;
    readonly Ai ai;
    readonly McServer server;

    public MainForm()
    {
        Text = "BlockForge AI";
        BackColor = Color.FromArgb(11, 13, 16);
        AutoScaleMode = AutoScaleMode.Dpi;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1440, area.Width), Math.Min(900, area.Height));
        MinimumSize = new Size(Math.Min(1100, area.Width), Math.Min(700, area.Height));
        StartPosition = FormStartPosition.CenterScreen;
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
        builder = new Builder(Send);
        ai = new Ai(Send, Origin);
        server = new McServer(Send);
        Load += async delegate { await Init(); };
        FormClosing += delegate(object s, FormClosingEventArgs e)
        {
            string what = builder.Busy ? "Es wird gerade gebaut." : server.Running ? "Der Testserver läuft noch und wird gestoppt." : ai.Busy ? "Der KI-Download läuft noch. Er wird beim nächsten Mal fortgesetzt." : null;
            if (what != null && e.CloseReason == CloseReason.UserClosing && MessageBox.Show(this, what + " Trotzdem beenden?", "BlockForge AI", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) { e.Cancel = true; return; }
            Hide(); builder.Cancel(); ai.Cancel(); server.StopAndWait(); ai.Kill();
        };
    }

    async Task Init()
    {
        try
        {
            string native = Path.Combine(Program.Root, "native");
            Directory.CreateDirectory(native);
            string loader = Path.Combine(native, "WebView2Loader.dll");
            byte[] dll = Program.Resource("WebView2Loader.dll");
            if (!File.Exists(loader) || !File.ReadAllBytes(loader).SequenceEqual(dll)) File.WriteAllBytes(loader, dll);
            CoreWebView2Environment.SetLoaderDllFolderPath(native);
            CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Root, "WebView2"));
            await view.EnsureCoreWebView2Async(env);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            if (MessageBox.Show(this, "Es fehlt die kostenlose „WebView2 Runtime“ von Microsoft. Download-Seite öffnen?", "BlockForge AI", MessageBoxButtons.YesNo) == DialogResult.Yes) OpenExternal("https://developer.microsoft.com/microsoft-edge/webview2/");
            Close(); return;
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "Die Oberfläche konnte nicht gestartet werden:\n" + ex.Message, "BlockForge AI", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close(); return;
        }
        CoreWebView2 core = view.CoreWebView2;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.AddWebResourceRequestedFilter(Origin + "/*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += delegate(object s, CoreWebView2WebResourceRequestedEventArgs e)
        {
            bool ok = new Uri(e.Request.Uri).AbsolutePath == "/";
            e.Response = core.Environment.CreateWebResourceResponse(new MemoryStream(ok ? page : new byte[0]), ok ? 200 : 404, ok ? "OK" : "Not Found", "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
        };
        core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e) { if (!IsOwn(e.Uri)) e.Cancel = true; };
        core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; if (e.IsUserInitiated) OpenExternal(e.Uri); };
        core.WebMessageReceived += OnMessage;
        core.ContainsFullScreenElementChanged += delegate
        {
            bool full = core.ContainsFullScreenElement;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = full ? FormBorderStyle.None : FormBorderStyle.Sizable;
            if (full) WindowState = FormWindowState.Maximized;
        };
        core.Navigate(Origin + "/");
    }

    static bool IsOwn(string uri) { return uri != null && uri.StartsWith(Origin + "/", StringComparison.Ordinal); }

    static void OpenExternal(string uri)
    {
        Uri u;
        if (Uri.TryCreate(uri, UriKind.Absolute, out u) && u.Scheme == "https") Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
    }

    void Send(Dictionary<string, object> msg)
    {
        if (IsDisposed || !IsHandleCreated) return;
        string text = json.Serialize(msg);
        try { BeginInvoke((Action)delegate { if (view.CoreWebView2 != null) view.CoreWebView2.PostWebMessageAsJson(text); }); }
        catch (InvalidOperationException) { }
    }

    void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!IsOwn(e.Source)) return;
        try
        {
            var m = json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson);
            switch (Convert.ToString(m["t"]))
            {
                case "hello": Send(new Dictionary<string, object> { { "t", "ready" }, { "tools", Tools.Ready }, { "ai", Ai.Installed }, { "pc", Pc.Info() } }); break;
                case "build": builder.Start(m); break;
                case "cancel": builder.Cancel(); break;
                case "folder": builder.OpenFolder(); break;
                case "wipe": server.StopAndWait(); builder.Wipe(); server.DeleteAll(); break;
                case "ai-start": ai.Start(Convert.ToBoolean(m["install"])); break;
                case "ai-cancel": ai.Cancel(); break;
                case "ai-remove": ai.Remove(); break;
                case "srv-start": server.Start(m, builder.FileOf(Convert.ToString(m["id"]))); break;
                case "srv-stop": server.Stop(); break;
                case "srv-cmd": server.Command(Convert.ToString(m["text"])); break;
                case "srv-folder": server.OpenFolder(Convert.ToString(m["id"])); break;
                case "srv-reset": server.ResetWorld(Convert.ToString(m["id"])); break;
                case "srv-del": server.Delete(Convert.ToString(m["id"])); break;
            }
        }
        catch (Exception ex) { Send(new Dictionary<string, object> { { "t", builder.Busy ? "done" : "fail" }, { "ok", false }, { "error", ex.Message } }); }
    }
}

sealed class Builder
{
    static readonly string Projects = Path.Combine(Program.Root, "projects");
    static readonly string Output = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "BlockForge AI");

    readonly Action<Dictionary<string, object>> send;
    CancellationTokenSource cancel;
    string lastFile, lastId;

    public Builder(Action<Dictionary<string, object>> send) { this.send = send; }

    public bool Busy { get { return cancel != null; } }
    // Nur die zuletzt für dieses Projekt gebaute JAR darf auf den Testserver.
    public string FileOf(string id) { return id == lastId ? lastFile : null; }
    public void Cancel() { CancellationTokenSource c = cancel; if (c != null) c.Cancel(); }

    void Log(string line, string kind) { send(new Dictionary<string, object> { { "t", "log" }, { "line", line }, { "kind", kind } }); }

    public async void Start(Dictionary<string, object> m)
    {
        if (Busy) return;
        var c = cancel = new CancellationTokenSource();
        var done = new Dictionary<string, object> { { "t", "done" }, { "ok", false } };
        try
        {
            string file = await Task.Run(delegate { return Build(m, c.Token); });
            lastFile = file; lastId = Convert.ToString(m["id"]);
            done["ok"] = true; done["file"] = file; done["name"] = Path.GetFileName(file); done["size"] = new FileInfo(file).Length;
        }
        catch (Exception ex)
        {
            if (c.IsCancellationRequested) done["cancelled"] = true;
            else done["error"] = ex.GetBaseException().Message;
        }
        finally { cancel = null; c.Dispose(); }
        send(done);
    }

    string Build(Dictionary<string, object> m, CancellationToken ct)
    {
        string id = Convert.ToString(m["id"]);
        if (!Regex.IsMatch(id, "^[a-z0-9]{4,40}$")) throw new InvalidDataException("Ungültige Projekt-ID");
        var files = (Dictionary<string, object>)m["files"];

        string step = "";
        Tools.InstallBuildTools(delegate(string text, int pct)
        {
            string key = text.Split(':')[0] + (pct < 0 ? "" : " " + pct / 10); if (key == step) return; // höchstens alle 10 % eine Zeile
            step = key; Log(text + (pct < 0 || text.Contains(" von ") ? "" : " (" + pct + " %)"), "info");
        }, ct);
        string dir = Path.GetFullPath(Path.Combine(Projects, id));
        Directory.CreateDirectory(dir);
        // Alte Quelldateien entfernen, Zwischenspeicher von Gradle behalten.
        foreach (string d in Directory.GetDirectories(dir)) { string n = Path.GetFileName(d); if (n != ".gradle" && n != "build") Directory.Delete(d, true); }
        foreach (string f in Directory.GetFiles(dir)) File.Delete(f);
        foreach (string sub in new[] { "libs", "distributions" }) { string p = Path.Combine(dir, "build", sub); if (Directory.Exists(p)) Directory.Delete(p, true); }

        Tools.WriteFiles(dir, files);

        Log("Gradle baut das Projekt. Beim ersten Mal werden Bibliotheken geladen, das kann mehrere Minuten dauern.", "info");
        int code = RunGradle(dir, ct);
        ct.ThrowIfCancellationRequested();
        if (code != 0) throw new Exception("Der Build ist fehlgeschlagen.");

        bool dist = m.ContainsKey("dist") && Convert.ToBoolean(m["dist"]);
        string outDir = Path.Combine(dir, "build", dist ? "distributions" : "libs");
        FileInfo result = !Directory.Exists(outDir) ? null : new DirectoryInfo(outDir).GetFiles(dist ? "*.zip" : "*.jar")
            .Where(f => !Regex.IsMatch(f.Name, "-(sources|javadoc|dev|slim|plain|unobfuscated)\\.jar$")).OrderByDescending(f => f.Length).FirstOrDefault();
        if (result == null) throw new Exception("Gradle war erfolgreich, hat aber keine Datei erzeugt.");
        Directory.CreateDirectory(Output);
        string final = Path.Combine(Output, result.Name);
        try { File.Copy(result.FullName, final, true); }
        catch (IOException) { throw new Exception(final + " ist gerade geöffnet. Stoppe den Server, der die Datei benutzt, und baue erneut."); }
        return final;
    }

    int RunGradle(string dir, CancellationToken ct)
    {
        ProcessStartInfo info = Tools.Hidden(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/d /s /c \"\"" + Path.Combine(Tools.Gradle, "bin", "gradle.bat") + "\" build --console=plain --no-daemon\"", dir);
        info.EnvironmentVariables["JAVA_HOME"] = Tools.Jdk;
        info.EnvironmentVariables["GRADLE_USER_HOME"] = Path.Combine(Program.Root, "gradle-home");
        info.EnvironmentVariables["JAVA_OPTS"] = "-Duser.language=en -Duser.country=US -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8";
        info.EnvironmentVariables.Remove("GRADLE_OPTS");
        using (var p = new Process { StartInfo = info })
        {
            p.OutputDataReceived += delegate(object s, DataReceivedEventArgs e) { if (!string.IsNullOrWhiteSpace(e.Data)) Log(e.Data, ""); };
            p.ErrorDataReceived += delegate(object s, DataReceivedEventArgs e) { if (!string.IsNullOrWhiteSpace(e.Data)) Log(e.Data, "err"); };
            p.Start(); ChildJob.Add(p); p.StandardInput.Close(); p.BeginOutputReadLine(); p.BeginErrorReadLine();
            using (ct.Register(delegate { Tools.KillTree(p); })) p.WaitForExit();
            return p.ExitCode;
        }
    }

    public void OpenFolder()
    {
        if (lastFile != null && File.Exists(lastFile)) Process.Start("explorer.exe", "/select,\"" + lastFile + "\"");
        else { Directory.CreateDirectory(Output); Process.Start("explorer.exe", "\"" + Output + "\""); }
    }

    // Löscht nur die internen Arbeitskopien, nicht die fertigen JARs in den Dokumenten.
    public void Wipe() { if (!Busy && Directory.Exists(Projects)) Directory.Delete(Projects, true); }
}
