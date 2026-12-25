// Gemeinsame Helfer: Downloads mit Prüfsumme und Fortsetzen, Java/Gradle, Prozesse, PC-Daten.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using Microsoft.Win32;

// text: was gerade passiert, pct: 0-100 oder -1, wenn unbekannt
delegate void Report(string text, int pct);

static class Net
{
    static readonly HttpClient http = Create();

    static HttpClient Create()
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        ServicePointManager.DefaultConnectionLimit = 8;
        var c = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
        c.DefaultRequestHeaders.UserAgent.ParseAdd("minecraft-dev-tool/1.0");
        return c;
    }

    public static string Text(string url, CancellationToken ct)
    {
        using (var limit = CancellationTokenSource.CreateLinkedTokenSource(ct))
        {
            limit.CancelAfter(30000);
            try
            {
                using (HttpResponseMessage r = http.GetAsync(url, limit.Token).GetAwaiter().GetResult())
                {
                    if (!r.IsSuccessStatusCode) throw new Exception("Der Download-Server antwortet mit Fehler " + (int)r.StatusCode + ": " + new Uri(url).Host);
                    return r.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                }
            }
            catch (HttpRequestException) { throw new Exception(Offline(url)); }
            catch (OperationCanceledException) { ct.ThrowIfCancellationRequested(); throw new Exception(Offline(url)); }
        }
    }

    static string Offline(string url) { return "Keine Verbindung zu " + new Uri(url).Host + ". Prüfe deine Internetverbindung und versuche es erneut."; }

    // Lädt nach target + ".part" und setzt einen abgebrochenen Download fort. Art der Prüfsumme ergibt sich aus der Länge.
    public static void Download(string name, string url, string hash, string target, Report report, CancellationToken ct)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        string part = target + ".part";
        for (int attempt = 1; ; attempt++)
        {
            try { Fetch(name, url, part, report, ct); break; }
            catch (OperationCanceledException) { ct.ThrowIfCancellationRequested(); if (attempt == 5) throw new Exception(Offline(url)); }
            catch (HttpRequestException) { if (attempt == 5) throw new Exception(Offline(url)); }
            catch (WebException) { if (attempt == 5) throw new Exception(Offline(url)); }
            catch (IOException) { if (attempt == 5 || Pc.Free < 100L << 20) throw; }
            report(name + ": Verbindung unterbrochen, neuer Versuch", -1);
            ct.WaitHandle.WaitOne(2000 * attempt); ct.ThrowIfCancellationRequested();
        }
        if (hash != null)
        {
            report(name + " wird geprüft", -1);
            if (Hash(part, hash.Length) != hash.ToLowerInvariant()) { File.Delete(part); throw new Exception(name + ": Die Prüfsumme stimmt nicht. Der Download wurde verworfen. Bitte versuche es erneut."); }
        }
        if (File.Exists(target)) File.Delete(target);
        File.Move(part, target);
    }

    static void Fetch(string name, string url, string part, Report report, CancellationToken ct)
    {
        long have = File.Exists(part) ? new FileInfo(part).Length : 0;
        using (var stall = CancellationTokenSource.CreateLinkedTokenSource(ct))
        using (var req = new HttpRequestMessage(HttpMethod.Get, url))
        {
            stall.CancelAfter(60000);
            if (have > 0) req.Headers.Range = new RangeHeaderValue(have, null);
            using (HttpResponseMessage r = http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, stall.Token).GetAwaiter().GetResult())
            {
                if (r.StatusCode == HttpStatusCode.RequestedRangeNotSatisfiable) return; // schon vollständig, die Prüfsumme entscheidet
                if (r.StatusCode == HttpStatusCode.NotFound) throw new Exception(name + " gibt es beim Anbieter nicht (mehr).");
                r.EnsureSuccessStatusCode();
                if (r.StatusCode != HttpStatusCode.PartialContent) have = 0;
                long total = have + (r.Content.Headers.ContentLength ?? 0), got = have; int last = -1;
                using (Stream input = r.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                using (var output = new FileStream(part, have > 0 ? FileMode.Append : FileMode.Create))
                {
                    var buf = new byte[262144]; int n;
                    while (true)
                    {
                        stall.CancelAfter(60000);
                        using (stall.Token.Register(input.Dispose))
                        {
                            try { n = input.Read(buf, 0, buf.Length); }
                            catch (Exception) { if (stall.IsCancellationRequested) throw new OperationCanceledException(); throw; }
                        }
                        if (n <= 0) break;
                        output.Write(buf, 0, n); got += n;
                        int pct = total > 0 ? (int)(got * 100 / total) : -1;
                        if (pct != last) { last = pct; report(name + ": " + Mb(got) + (total > 0 ? " von " + Mb(total) : ""), pct); }
                    }
                }
                ct.ThrowIfCancellationRequested();
                if (r.Content.Headers.ContentLength != null && got < total) throw new IOException("Download unvollständig");
            }
        }
    }

    static string Mb(long n) { return n >= 1L << 30 ? (n / 1073741824.0).ToString("0.0", new System.Globalization.CultureInfo("de-DE")) + " GB" : n / 1048576 + " MB"; }

    static string Hash(string file, int length)
    {
        using (HashAlgorithm h = length == 32 ? MD5.Create() : length == 40 ? SHA1.Create() : length == 64 ? (HashAlgorithm)SHA256.Create() : SHA512.Create())
        using (FileStream f = File.OpenRead(file)) return BitConverter.ToString(h.ComputeHash(f)).Replace("-", "").ToLowerInvariant();
    }
}

static class Tools
{
    const string GradleVersion = "9.9.4";
    static readonly string Dir = Path.Combine(Program.Root, "tools");
    public static readonly string Jdk = Path.Combine(Dir, "jdk-25.0.5.1");
    public static readonly string Gradle = Path.Combine(Dir, "gradle-" + GradleVersion);

    public static bool Ready { get { return File.Exists(Path.Combine(Jdk, "bin", "java.exe")) && File.Exists(Path.Combine(Gradle, "bin", "gradle.bat")); } }

    public static void InstallBuildTools(Report report, CancellationToken ct)
    {
        Java(25, report, ct);
        Install("Gradle " + GradleVersion, "https://services.gradle.org/distributions/gradle-" + GradleVersion + "-bin.zip", "b2e9488498a2495d12f499d55c9a16fc48b1961ef051d384e13276e333de9f9b", Gradle, report, ct);
    }

    // Liefert java.exe in der gewünschten Hauptversion und lädt sie bei Bedarf (Eclipse Temurin).
    public static string Java(int version, Report report, CancellationToken ct)
    {
        string dir;
        if (version >= 25)
        {
            dir = Jdk;
            Install("Java 25", "https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jdk_x64_windows_hotspot_25.0.5.1_2.zip", "849d380ab0a64d9098e7d3a2de28beb73841c3b255c8284f019ccd8748c5eb5b", dir, report, ct);
        }
        else if (version >= 21)
        {
            dir = Path.Combine(Dir, "jre-21.0.13.1");
            Install("Java 21", "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jre_x64_windows_hotspot_21.0.13.1_2.zip", "e15ee1e54a5a3b38027a09cedfa87bc3348d7dd3ce50866dd3d9671d7fffc6c1", dir, report, ct);
        }
        else
        {
            dir = Path.Combine(Dir, "jre-17.0.21.1");
            Install("Java 17", "https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jre_x64_windows_hotspot_17.0.21.1_2.zip", "739d8f2fd286dc2736d55cc8c9260980baefd275ad48cda242335bb0f08e0795", dir, report, ct);
        }
        return Path.Combine(dir, "bin", "java.exe");
    }

    static readonly object gate = new object();

    static void Install(string name, string url, string sha, string target, Report report, CancellationToken ct)
    {
        lock (gate)
        {
            if (Directory.Exists(target)) return;
            string zip = target + ".zip", tmp = target + ".tmp";
            if (Directory.Exists(tmp)) Directory.Delete(tmp, true);
            Net.Download(name, url, sha, zip, report, ct);
            Unzip(name, zip, tmp, report, ct);
            Directory.Move(Directory.GetDirectories(tmp).Single(), target);
            Directory.Delete(tmp, true); File.Delete(zip);
        }
    }

    public static void Unzip(string name, string zip, string dir, Report report, CancellationToken ct)
    {
        string root = Path.GetFullPath(dir) + "\\";
        using (ZipArchive a = ZipFile.OpenRead(zip))
        {
            long total = Math.Max(1, a.Entries.Sum(e => e.Length)), done = 0; int last = -1;
            foreach (ZipArchiveEntry e in a.Entries)
            {
                ct.ThrowIfCancellationRequested();
                string path = Path.GetFullPath(Path.Combine(dir, e.FullName));
                if (!path.StartsWith(root, StringComparison.OrdinalIgnoreCase)) { if (path + "\\" == root) continue; throw new InvalidDataException("Ungültiger Pfad im Archiv"); }
                if (e.FullName.EndsWith("/", StringComparison.Ordinal)) { Directory.CreateDirectory(path); continue; }
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                e.ExtractToFile(path, true); done += e.Length;
                int pct = (int)(done * 100 / total); if (pct != last) { last = pct; report(name + " wird entpackt", pct); }
            }
        }
    }

    // Schreibt Projektdateien und lässt keine Pfade außerhalb von dir zu.
    public static void WriteFiles(string dir, Dictionary<string, object> files)
    {
        foreach (KeyValuePair<string, object> kv in files)
        {
            string target = Path.GetFullPath(Path.Combine(dir, kv.Key.Replace('/', '\\')));
            if (!target.StartsWith(dir + "\\", StringComparison.OrdinalIgnoreCase) || kv.Key.IndexOf(':') >= 0) throw new InvalidDataException("Ungültiger Dateipfad: " + kv.Key);
            Directory.CreateDirectory(Path.GetDirectoryName(target));
            string text = Convert.ToString(kv.Value);
            File.WriteAllBytes(target, text.StartsWith("base64:", StringComparison.Ordinal) ? Convert.FromBase64String(text.Substring(7)) : new UTF8Encoding(false).GetBytes(text));
        }
    }

    public static ProcessStartInfo Hidden(string exe, string args, string dir)
    {
        var i = new ProcessStartInfo(exe, args)
        {
            WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, RedirectStandardInput = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
        };
        i.EnvironmentVariables.Remove("JAVA_TOOL_OPTIONS"); i.EnvironmentVariables.Remove("_JAVA_OPTIONS"); i.EnvironmentVariables.Remove("JDK_JAVA_OPTIONS");
        return i;
    }

    public static void KillTree(Process p)
    {
        try
        {
            if (p.HasExited) return;
            using (Process k = Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "taskkill.exe"), "/T /F /PID " + p.Id) { UseShellExecute = false, CreateNoWindow = true })) k.WaitForExit(8000);
        }
        catch (InvalidOperationException) { }
    }
}

// Windows beendet alle Prozesse in dieser Gruppe, sobald BlockForge endet, auch nach einem Absturz.
static class ChildJob
{
    [StructLayout(LayoutKind.Sequential)]
    struct Limits
    {
        public long PerProcessTime, PerJobTime; public uint Flags; public UIntPtr MinSet, MaxSet; public uint ActiveLimit; public UIntPtr Affinity; public uint Priority, Scheduling;
        public ulong R1, R2, R3, R4, R5, R6; public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits info, int size);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    static readonly IntPtr job = Create();

    static IntPtr Create()
    {
        IntPtr j = CreateJobObject(IntPtr.Zero, null);
        var l = new Limits { Flags = 0x2000 }; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        SetInformationJobObject(j, 9, ref l, Marshal.SizeOf(typeof(Limits)));
        return j;
    }

    public static void Add(Process p) { try { AssignProcessToJobObject(job, p.Handle); } catch (InvalidOperationException) { } }
}

static class Pc
{
    public static long Free { get { return new DriveInfo(Path.GetPathRoot(Program.Root)).AvailableFreeSpace; } }

    public static Dictionary<string, object> Info()
    {
        string gpu = ""; long vram = 0;
        try
        {
            using (RegistryKey c = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}"))
                foreach (string n in c.GetSubKeyNames().Where(x => x.Length == 4))
                    using (RegistryKey k = c.OpenSubKey(n))
                    {
                        object size = k.GetValue("HardwareInformation.qwMemorySize");
                        long v = size is long ? (long)size : 0;
                        if (v > vram || gpu == "") { vram = Math.Max(v, vram); gpu = Convert.ToString(k.GetValue("DriverDesc")); }
                    }
        }
        catch (Exception) { }
        return new Dictionary<string, object> { { "gpu", gpu }, { "vram", vram }, { "ram", (long)new Microsoft.VisualBasic.Devices.ComputerInfo().TotalPhysicalMemory }, { "free", Free } };
    }

    public static bool IsAmd { get { return Convert.ToString(Info()["gpu"]).IndexOf("Radeon", StringComparison.OrdinalIgnoreCase) >= 0 || Convert.ToString(Info()["gpu"]).IndexOf("AMD", StringComparison.OrdinalIgnoreCase) >= 0; } }
}
