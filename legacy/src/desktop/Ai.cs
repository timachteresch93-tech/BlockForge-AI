// Eingebaute lokale KI: lädt Ollama einmalig, startet es unsichtbar und beendet es mit der App.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;

sealed class Ai
{
    const string Version = "0.40.26";
    const string Base = "https://github.com/ollama/ollama/releases/download/v" + Version + "/";
    static readonly string Dir = Path.Combine(Program.Root, "ai");
    static readonly string Engine = Path.Combine(Dir, "ollama-" + Version);
    static readonly string Exe = Path.Combine(Engine, "ollama.exe");
    static readonly string LogFile = Path.Combine(Dir, "ki.log");

    readonly Action<Dictionary<string, object>> send;
    readonly string origin;
    readonly object logGate = new object();
    CancellationTokenSource cancel;
    Process process;
    string url;

    public Ai(Action<Dictionary<string, object>> send, string origin) { this.send = send; this.origin = origin; }

    public static bool Installed { get { return File.Exists(Exe); } }
    public bool Busy { get { return cancel != null; } }
    public void Cancel() { CancellationTokenSource c = cancel; if (c != null) c.Cancel(); }

    void State(string state, string text, int pct)
    {
        send(new Dictionary<string, object> { { "t", "ai" }, { "state", state }, { "text", text }, { "pct", pct }, { "installed", Installed }, { "url", url } });
    }

    public async void Start(bool install)
    {
        if (Busy) return;
        if (process != null && !process.HasExited && url != null) { State("on", "", 100); return; }
        if (!Installed && !install) { State("off", "", 0); return; }
        var c = cancel = new CancellationTokenSource();
        string error = null;
        try { await Task.Run(delegate { if (!Installed) Install(c.Token); Launch(c.Token); }); }
        catch (Exception ex) { error = c.IsCancellationRequested ? "" : ex.GetBaseException().Message; }
        cancel = null; c.Dispose();
        if (error == null) State("on", "", 100);
        else { Kill(); State(error == "" ? "off" : "error", error, 0); }
    }

    void Install(CancellationToken ct)
    {
        Report r = delegate(string text, int pct) { State("work", text, pct); };
        if (Pc.Free < 9L << 30) throw new Exception("Auf deinem Laufwerk sind weniger als 9 GB frei. Bitte schaffe zuerst Platz.");
        string tmp = Path.Combine(Dir, "tmp");
        if (Directory.Exists(tmp)) Directory.Delete(tmp, true);
        var parts = new List<string[]> { new[] { "KI-Programm", "ollama-windows-amd64.zip", "29af00634c3e9122d0c48bc4973b96b5a1fd62ce359b0a25043c36c522bfc891" } };
        if (Pc.IsAmd) parts.Add(new[] { "Zusatz für AMD-Grafikkarten", "ollama-windows-amd64-rocm.zip", "8a02edbdb748f02c37d19e489bc9d2f014ef67a8461f40952a4076be0599ade6" });
        foreach (string[] p in parts) if (!File.Exists(Path.Combine(Dir, p[1]))) Net.Download(p[0], Base + p[1], p[2], Path.Combine(Dir, p[1]), r, ct);
        foreach (string[] p in parts) Tools.Unzip(p[0], Path.Combine(Dir, p[1]), tmp, r, ct);
        foreach (string old in Directory.GetDirectories(Dir, "ollama-*")) Directory.Delete(old, true);
        Directory.Move(tmp, Engine);
        foreach (string[] p in parts) File.Delete(Path.Combine(Dir, p[1]));
        if (!Installed) throw new Exception("Das KI-Programm wurde unvollständig entpackt. Ein Virenschutz könnte Dateien blockiert haben.");
    }

    void Launch(CancellationToken ct)
    {
        State("work", "KI wird gestartet", -1);
        Kill();
        int port;
        var l = new TcpListener(IPAddress.Loopback, 0); l.Start(); port = ((IPEndPoint)l.LocalEndpoint).Port; l.Stop();
        string address = "http://127.0.0.1:" + port;
        ProcessStartInfo i = Tools.Hidden(Exe, "serve", Engine);
        foreach (string k in i.EnvironmentVariables.Keys.Cast<string>().Where(k => k.StartsWith("OLLAMA_", StringComparison.OrdinalIgnoreCase)).ToList()) i.EnvironmentVariables.Remove(k);
        i.EnvironmentVariables["OLLAMA_HOST"] = "127.0.0.1:" + port;
        i.EnvironmentVariables["OLLAMA_MODELS"] = Path.Combine(Dir, "models");
        i.EnvironmentVariables["OLLAMA_ORIGINS"] = origin;
        i.EnvironmentVariables["OLLAMA_NO_CLOUD"] = "1";
        i.EnvironmentVariables["OLLAMA_NUM_PARALLEL"] = "1";
        i.EnvironmentVariables["OLLAMA_FLASH_ATTENTION"] = "1";
        File.WriteAllText(LogFile, "");
        var p = new Process { StartInfo = i, EnableRaisingEvents = true };
        DataReceivedEventHandler log = delegate(object s, DataReceivedEventArgs e) { if (e.Data != null) lock (logGate) { try { if (new FileInfo(LogFile).Length < 4 << 20) File.AppendAllText(LogFile, e.Data + "\r\n"); } catch (IOException) { } } };
        p.OutputDataReceived += log; p.ErrorDataReceived += log;
        p.Exited += delegate { if (ReferenceEquals(p, process) && !Busy) { process = null; url = null; State("error", "Die KI wurde unerwartet beendet.", 0); } };
        p.Start(); ChildJob.Add(p); p.StandardInput.Close(); p.BeginOutputReadLine(); p.BeginErrorReadLine();
        process = p;
        for (int n = 0; n < 120; n++)
        {
            ct.ThrowIfCancellationRequested();
            if (p.HasExited) throw new Exception("Die KI konnte nicht starten. Details stehen in " + LogFile);
            try { Net.Text(address + "/api/version", ct); url = address; return; }
            catch (OperationCanceledException) { throw; }
            catch (Exception) { ct.WaitHandle.WaitOne(500); }
        }
        throw new Exception("Die KI antwortet nicht. Starte BlockForge AI neu.");
    }

    public void Kill() { Process p = process; process = null; url = null; if (p != null) Tools.KillTree(p); }

    // Entfernt Programm und Modelle. Projekte bleiben unberührt.
    public void Remove()
    {
        if (Busy) return;
        Kill();
        for (int n = 0; Directory.Exists(Dir); n++)
        {
            try { Directory.Delete(Dir, true); }
            catch (Exception) { if (n == 10) throw new Exception("Einige KI-Dateien sind noch in Benutzung. Starte die App neu und versuche es erneut."); Thread.Sleep(300); }
        }
        State("off", "", 0);
    }
}
