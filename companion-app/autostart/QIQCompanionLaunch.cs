// Steam launch-option wrapper: starts QIQ Companion, then runs the game command Steam passes and
// waits for it, so Steam's playtime and "running" state are unchanged.
// Steam launch option:  "<path>\QIQCompanionLaunch.exe" %command% --lua-heap-mb-size 2048
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;

static class QIQCompanionLaunch
{
    // Paths are relative to this exe: keep it in companion-app\autostart, next to companion-app\app.
    static readonly string App = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "app"));
    static readonly string Electron = Path.Combine(App, "node_modules", "electron", "dist", "electron.exe");

    static string Quote(string a)
    {
        if (a.Length > 0 && a.IndexOfAny(new[] { ' ', '\t', '"' }) < 0) return a;
        return "\"" + a.Replace("\"", "\\\"") + "\"";
    }

    // Starts the app unless it already runs (the app is single-instance anyway).
    public static void StartCompanion()
    {
        try
        {
            if (!File.Exists(Electron)) return;
            bool running = Process.GetProcessesByName("electron").Any(p =>
            {
                try { return string.Equals(p.MainModule.FileName, Electron, StringComparison.OrdinalIgnoreCase); }
                catch { return false; }
            });
            if (running) return;
            // Win32_Process.Create starts it from the WMI host, not as our child, so it is outside the
            // process tree / job Steam watches: Steam stops showing "Running" when the game closes,
            // and closing the game does not close the app.
            using (var mc = new System.Management.ManagementClass("Win32_Process"))
            {
                var inParams = mc.GetMethodParameters("Create");
                inParams["CommandLine"] = Quote(Electron) + " " + Quote(App);
                inParams["CurrentDirectory"] = App;
                mc.InvokeMethod("Create", inParams, null);
            }
        }
        catch { }
    }

    static int Main(string[] args)
    {
        StartCompanion();
        if (args.Length == 0) return 0;
        var psi = new ProcessStartInfo(args[0], string.Join(" ", args.Skip(1).Select(Quote)))
        {
            UseShellExecute = false,
            WorkingDirectory = Path.GetDirectoryName(args[0]) ?? Environment.CurrentDirectory,
        };
        try
        {
            int code;
            using (var p = Process.Start(psi)) { p.WaitForExit(); code = p.ExitCode; }
            // The official launcher may exit once it has started Darktide.exe; stay until the game
            // closes so the wrapper's lifetime matches the game's.
            foreach (var g in Process.GetProcessesByName("Darktide")) { try { g.WaitForExit(); } catch { } }
            return code;
        }
        catch { return 1; }
    }
}
