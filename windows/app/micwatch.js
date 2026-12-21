'use strict';
/*
 * Watches which apps are using the microphone right now.
 *
 * Windows records every microphone session per app under
 *   HKCU\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone
 * Packaged (Store) apps are direct subkeys; classic desktop apps live under
 * NonPackaged with their exe path ('\' replaced by '#'). While an app is
 * capturing, LastUsedTimeStart is set and LastUsedTimeStop is 0.
 */
const { execFile } = require('child_process');
const path = require('path');
const { EventEmitter } = require('events');

const MIC_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';

function friendlyFromPackage(pkg) {
  // "OpenAI.ChatGPT-Desktop_2p2nqsd0c76g0" -> "ChatGPT-Desktop"
  const base = pkg.split('_')[0];
  const parts = base.split('.');
  return parts.length > 1 ? parts.slice(1).join('.') : base;
}

function parseRegOutput(out) {
  const apps = new Map();
  let current = null;
  const lines = String(out || '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (!line) continue;
    if (/^HKEY_/i.test(line)) {
      const idx = line.toLowerCase().indexOf('\\consentstore\\microphone\\');
      if (idx < 0) { current = null; continue; }
      const rest = line.slice(idx + '\\consentstore\\microphone\\'.length);
      if (!rest || /^nonpackaged$/i.test(rest)) { current = null; continue; }
      let app;
      if (/^nonpackaged\\/i.test(rest)) {
        const exePath = rest.slice('nonpackaged\\'.length).replace(/#/g, '\\');
        const exe = path.win32.basename(exePath);
        app = {
          id: 'exe:' + exe.toLowerCase(),
          name: exe.replace(/\.exe$/i, ''),
          exe: exe.toLowerCase(),
          path: exePath,
          packaged: false,
        };
      } else {
        if (rest.includes('\\')) { current = null; continue; }
        app = {
          id: 'pkg:' + rest.split('_')[0].toLowerCase(),
          name: friendlyFromPackage(rest),
          exe: '',
          path: rest,
          packaged: true,
        };
      }
      app.start = 0n;
      app.stop = 0n;
      app.hasStart = false;
      app.hasStop = false;
      current = app;
      // Several exe paths (e.g. app updates) can share one id: merge below.
      const prev = apps.get(app.id);
      apps.set(app.id + '|' + rest, app);
      if (!prev) apps.set(app.id, null);
      continue;
    }
    if (!current) continue;
    const m = line.match(/^\s+(LastUsedTimeStart|LastUsedTimeStop)\s+REG_QWORD\s+(0x[0-9a-f]+)/i);
    if (!m) continue;
    let v = 0n;
    try { v = BigInt(m[2]); } catch (e) { v = 0n; }
    if (/start/i.test(m[1])) { current.start = v; current.hasStart = true; } else { current.stop = v; current.hasStop = true; }
  }

  // Merge entries with the same id.
  const merged = new Map();
  for (const [key, app] of apps) {
    if (!app || !key.includes('|')) continue;
    const active = app.hasStart && app.start > 0n && app.hasStop && app.stop === 0n;
    const last = app.start > app.stop ? app.start : app.stop;
    const prev = merged.get(app.id);
    if (!prev) {
      merged.set(app.id, { id: app.id, name: app.name, exe: app.exe, path: app.path, packaged: app.packaged, active, last });
    } else {
      prev.active = prev.active || active;
      if (last > prev.last) { prev.last = last; prev.path = app.path; prev.name = app.name; }
    }
  }
  return [...merged.values()].map((a) => Object.assign(a, { last: Number(a.last) }));
}

class MicWatcher extends EventEmitter {
  constructor(opts) {
    super();
    this.interval = (opts && opts.interval) || 600;
    this.reader = (opts && opts.reader) || defaultReader;
    this.timer = null;
    this.busy = false;
    this.apps = [];
    this.lastSig = '';
  }

  start() {
    if (this.timer) return;
    const tick = async () => {
      if (this.busy) return;
      this.busy = true;
      try {
        const out = await this.reader();
        const apps = parseRegOutput(out);
        this.apps = apps;
        const sig = apps.map((a) => a.id + (a.active ? '1' : '0')).sort().join(',');
        if (sig !== this.lastSig) {
          this.lastSig = sig;
          this.emit('change', apps);
        }
      } catch (err) {
        this.emit('error', err);
      } finally {
        this.busy = false;
      }
    };
    tick();
    this.timer = setInterval(tick, this.interval);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
}

function defaultReader() {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') return resolve('');
    execFile('reg', ['query', MIC_KEY, '/s'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      if (err && !stdout) return reject(err);
      resolve(stdout);
    });
  });
}

module.exports = { MicWatcher, parseRegOutput, MIC_KEY };
