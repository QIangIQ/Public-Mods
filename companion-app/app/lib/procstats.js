// Darktide's own CPU and memory use, read by the app (not in game, so the game pays nothing).
// One hidden PowerShell loop per Darktide process prints, every 2 s: total processor time (ms), working set and
// private bytes of that pid, and once every 5 lines the system's free / total physical memory (Win32_OperatingSystem,
// KB). CPU % = processor-time delta / (wall-time delta x logical cores), the way QIangIQsPerformanceMonitor
// computes it from GetProcessTimes (QIangIQsPerformanceMonitor.lua:770-860).
'use strict';
const { spawn } = require('child_process');
const os = require('os');

class ProcStats {
  constructor(onSample) { this.onSample = onSample; this.child = null; this.pid = null; this.prev = null; this.last = null; this.sys = null; }

  watch(pid) {
    if (pid === this.pid) return;
    this.stop(); this.pid = pid || null; this.prev = null; this.last = null;
    if (!pid) { this.onSample(null); return; }
    const ps = `$i=0; while($true){ $p=Get-Process -Id ${Number(pid)} -ErrorAction SilentlyContinue; if(-not $p){ 'gone'; break };`
      + ` $s=''; if($i % 5 -eq 0){ $o=Get-CimInstance Win32_OperatingSystem; $s=' '+$o.FreePhysicalMemory+' '+$o.TotalVisibleMemorySize };`
      + ` [Console]::Out.WriteLine(('{0} {1} {2}' -f [int64]$p.TotalProcessorTime.TotalMilliseconds,$p.WorkingSet64,$p.PrivateMemorySize64)+$s); [Console]::Out.Flush(); $i++; Start-Sleep -Seconds 2 }`;
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    this.child = child; let buf = '';
    child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); this.line(line); } });
    child.on('exit', () => { if (this.child === child) { this.child = null; } });
  }

  line(line) {
    if (!line || line === 'gone') return;
    const n = line.split(/\s+/).map(Number); if (n.length < 3 || n.some((x) => !isFinite(x))) return;
    const now = Date.now();
    if (n.length >= 5) this.sys = { free_mb: n[3] / 1024, total_mb: n[4] / 1024 };
    let cpu = null;
    if (this.prev && now > this.prev.t) cpu = Math.max(0, (n[0] - this.prev.cpu) / ((now - this.prev.t) * os.cpus().length) * 100);
    this.prev = { t: now, cpu: n[0] };
    this.last = { cpu_pct: cpu == null ? null : Math.round(cpu * 10) / 10, ws_mb: Math.round(n[1] / 1048576), private_mb: Math.round(n[2] / 1048576),
      sys_used_pct: this.sys ? Math.round((1 - this.sys.free_mb / this.sys.total_mb) * 1000) / 10 : null, sys_total_gb: this.sys ? Math.round(this.sys.total_mb / 102.4) / 10 : null };
    this.onSample(this.last);
  }

  stop() { if (this.child) { try { this.child.kill(); } catch (e) { /* gone */ } this.child = null; } }
}

module.exports = { ProcStats };
