// Is Darktide running, and how was it started? Cheap tasklist poll every 3 s; when Darktide.exe appears,
// one CIM query reads its parent process: launcher\LauncherSkip*.exe (skips the launcher, starts
// binaries\Darktide.exe directly), launcher\Launcher.exe (official, what Steam starts), or something else.
'use strict';
const { execFile } = require('child_process');

function tasklist(cb) {
  execFile('tasklist', ['/FI', 'IMAGENAME eq Darktide.exe', '/FO', 'CSV', '/NH'], { windowsHide: true }, (err, out) => {
    if (err) return cb(null);
    const m = /"Darktide\.exe","(\d+)"/i.exec(out || '');
    cb(m ? Number(m[1]) : null);
  });
}

function parentOf(pid, cb) {
  const ps = `$p=Get-CimInstance Win32_Process -Filter "ProcessId=${pid}"; $q=Get-CimInstance Win32_Process -Filter ("ProcessId="+$p.ParentProcessId); if($q){$q.Name+"|"+$q.ExecutablePath}else{"(exited)|"}`;
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 15000 }, (err, out) => {
    const [name, exe] = String(out || '').trim().split('|');
    cb({ name: name || 'unknown', exe: exe || '' });
  });
}

function classify(parent) {
  const n = (parent.name || '').toLowerCase();
  if (n.startsWith('launcherskip')) return 'LauncherSkip';
  if (n === 'launcher.exe') return 'Launcher';
  if (n === '(exited)') return 'launcher exited (LauncherSkip or Launcher)';
  return parent.name || 'unknown';
}

function start(onChange) {
  let pid = null;
  const tick = () => tasklist((p) => {
    if (p === pid) return;
    pid = p;
    if (!p) return onChange({ running: false });
    onChange({ running: true, pid: p, via: 'checking' });
    parentOf(p, (parent) => { if (pid === p) onChange({ running: true, pid: p, via: classify(parent), parent: parent.exe }); });
  });
  tick();
  return setInterval(tick, 3000);
}

module.exports = { start, classify };
