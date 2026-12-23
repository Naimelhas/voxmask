'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, shell, Notification, globalShortcut, session, powerMonitor, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { MicWatcher } = require('./micwatch');
const agents = require('./agents');
const TONES = require('./tones');

const TEST = process.env.VOXMASK_TEST === '1';
const STOP_GRACE_MS = 2500;
const SHORTCUT = 'Control+Alt+M';

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}
app.setAppUserModelId('app.voxmask.desktop');

// ---------------- Settings ----------------
const DEFAULTS = {
  maskOn: true, // disguise voice (off = real voice passes through to AI apps)
  mode: 'auto', // 'auto' = only while an AI app uses the mic, 'always' = keep running
  tone: 'shadow',
  fine: 0,
  scramble: true,
  micId: 'default',
  agentOverrides: {}, // app id -> true/false
  startWithWindows: true,
  notify: true,
  setupDone: false,
  hiddenTipShown: false,
};
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = Object.assign({}, DEFAULTS);
function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    settings = Object.assign({}, DEFAULTS, raw);
  } catch (e) {
    settings = Object.assign({}, DEFAULTS);
  }
  if (!TONES.some((t) => t.id === settings.tone)) settings.tone = DEFAULTS.tone;
  if (!settings.agentOverrides || typeof settings.agentOverrides !== 'object') settings.agentOverrides = {};
}
let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
      const tmp = settingsFile() + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
      fs.renameSync(tmp, settingsFile());
    } catch (e) {
      console.error('Could not save settings', e);
    }
  }, 150);
}

// ---------------- State ----------------
let engineWin = null;
let uiWin = null;
let tray = null;
let quitting = false;
let watcher = null;
let micApps = [];
let engineStatus = { ready: false, running: false, cable: null, mics: [], micLabel: '', error: '', level: 0 };
let run = false;
let stopTimer = null;
let lastAgentNames = [];

function activeAgents() {
  return micApps.filter((a) => a.active && !agents.isSelf(a) && agents.isAgent(a, settings.agentOverrides));
}

function appList() {
  return micApps
    .filter((a) => !agents.isSelf(a))
    .map((a) => ({
      id: a.id,
      name: agents.displayName(a),
      rawName: a.name,
      active: a.active,
      agent: agents.isAgent(a, settings.agentOverrides),
      known: !!agents.knownAgent(a),
      call: agents.isCallApp(a),
      last: a.last,
    }))
    .sort((x, y) => (y.agent - x.agent) || (y.active - x.active) || x.name.localeCompare(y.name));
}

function publicState() {
  const act = activeAgents();
  return {
    settings,
    tones: TONES,
    engine: engineStatus,
    apps: appList(),
    activeAgents: act.map((a) => agents.displayName(a)),
    running: engineStatus.running,
    wantRun: run,
    cableFound: !!engineStatus.cable,
    shortcut: SHORTCUT.replace('Control', 'Ctrl'),
    platformOk: process.platform === 'win32' || TEST,
    version: app.getVersion(),
  };
}

function decide() {
  const act = activeAgents();
  const cableOk = !!engineStatus.cable || TEST;
  const want = cableOk && (settings.mode === 'always' || act.length > 0);
  if (want) {
    clearTimeout(stopTimer);
    stopTimer = null;
    if (!run) {
      run = true;
      const names = act.map((a) => agents.displayName(a));
      if (settings.notify && names.length && settings.mode === 'auto') {
        showNotice(settings.maskOn ? 'Masking your voice for ' + names.join(', ') : 'Passing your real voice to ' + names.join(', '),
          settings.maskOn ? 'Tone: ' + toneName() + '. Press ' + SHORTCUT.replace('Control', 'Ctrl') + ' to switch masking off.' : 'Masking is off.',
          settings.maskOn);
      }
      lastAgentNames = names;
    }
  } else if (run && !stopTimer) {
    // Short grace period so brief mic pauses do not restart the mic.
    stopTimer = setTimeout(() => {
      stopTimer = null;
      run = false;
      pushEngine();
      broadcast();
      updateTray();
    }, settings.mode === 'always' ? 0 : STOP_GRACE_MS);
  }
  pushEngine();
  broadcast();
  updateTray();
}

function toneName() {
  const t = TONES.find((x) => x.id === settings.tone);
  return t ? t.name : settings.tone;
}

function pushEngine() {
  if (!engineWin || engineWin.isDestroyed()) return;
  engineWin.webContents.send('engine:config', {
    run,
    active: settings.maskOn,
    tone: settings.tone,
    fine: settings.fine,
    scramble: settings.scramble,
    micId: settings.micId,
    test: TEST,
  });
}

function broadcast() {
  if (uiWin && !uiWin.isDestroyed()) uiWin.webContents.send('state', publicState());
}

// On-screen notice in the corner of the screen. It doesn't depend on Windows
// notification settings or Focus Assist, so the user always sees that masking
// started. Falls back to a Windows notification if the notice can't be shown.
let noticeWin = null;
let noticeTimer = null;
const NOTICE_MS = 4500;
function showNotice(title, body, live) {
  try {
    const W = 400;
    const H = 112;
    const area = screen.getPrimaryDisplay().workArea;
    if (!noticeWin || noticeWin.isDestroyed()) {
      noticeWin = new BrowserWindow({
        width: W,
        height: H,
        show: false,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        focusable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        hasShadow: false,
        backgroundColor: '#00000000',
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
      });
      noticeWin.setAlwaysOnTop(true, 'screen-saver');
      noticeWin.setIgnoreMouseEvents(true);
      noticeWin.webContents.on('will-navigate', (e) => e.preventDefault());
    }
    noticeWin.setBounds({ x: area.x + area.width - W - 12, y: area.y + area.height - H - 12, width: W, height: H });
    noticeWin.loadFile(path.join(__dirname, 'ui', 'notice.html'), {
      query: { title, body, state: live ? 'on' : 'off', ms: String(NOTICE_MS) },
    }).then(() => {
      if (noticeWin && !noticeWin.isDestroyed()) noticeWin.showInactive();
    }).catch(() => notify(title, body));
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { if (noticeWin && !noticeWin.isDestroyed()) noticeWin.hide(); }, NOTICE_MS);
  } catch (e) {
    notify(title, body);
  }
}

function notify(title, body) {
  try {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, icon: iconPath('icon.png'), silent: true });
    n.on('click', showUi);
    n.show();
  } catch (e) { /* ignore */ }
}

// ---------------- Windows ----------------
function iconPath(name) {
  return path.join(__dirname, 'assets', name);
}

function createEngine() {
  engineWin = new BrowserWindow({
    show: false,
    width: 300,
    height: 200,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  engineWin.loadFile(path.join(__dirname, 'engine', 'engine.html'));
  engineWin.webContents.on('render-process-gone', () => {
    // Recover automatically if the audio process ever crashes.
    engineStatus = Object.assign({}, engineStatus, { ready: false, running: false });
    setTimeout(() => {
      if (quitting) return;
      try { engineWin.destroy(); } catch (e) { /* ignore */ }
      createEngine();
    }, 1000);
  });
}

function showUi() {
  if (uiWin && !uiWin.isDestroyed()) {
    if (uiWin.isMinimized()) uiWin.restore();
    uiWin.show();
    uiWin.focus();
    return;
  }
  uiWin = new BrowserWindow({
    width: 460,
    height: 760,
    minWidth: 400,
    minHeight: 560,
    show: false,
    title: 'VoxMask',
    backgroundColor: '#0c0c11',
    icon: iconPath('icon.png'),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0c0c11', symbolColor: '#c9c7d8', height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  uiWin.setMenu(null);
  uiWin.loadFile(path.join(__dirname, 'ui', 'index.html'));
  uiWin.once('ready-to-show', () => uiWin.show());
  uiWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  uiWin.webContents.on('will-navigate', (e) => e.preventDefault());
  uiWin.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    uiWin.hide();
    if (!settings.hiddenTipShown) {
      settings.hiddenTipShown = true;
      saveSettings();
      notify('VoxMask is still running', 'It keeps protecting your voice from the system tray. Right-click the tray icon to quit.');
    }
  });
}

// ---------------- Tray ----------------
function trayImage(active) {
  const img = nativeImage.createFromPath(iconPath(active ? 'tray-active.png' : 'tray.png'));
  return img.isEmpty() ? nativeImage.createEmpty() : img;
}

function statusLine() {
  if (!engineStatus.cable && !TEST) return 'Setup needed: virtual mic not found';
  if (engineStatus.running) {
    const who = activeAgents().map((a) => agents.displayName(a));
    if (!settings.maskOn) return 'Real voice' + (who.length ? ' → ' + who.join(', ') : '');
    return 'Masking' + (who.length ? ' for ' + who.join(', ') : '') + ' · ' + toneName();
  }
  return settings.mode === 'auto' ? 'Waiting for an AI app to use the mic' : 'Starting…';
}

function updateTray() {
  if (!tray) return;
  const live = engineStatus.running && settings.maskOn;
  tray.setImage(trayImage(live));
  tray.setToolTip('VoxMask · ' + statusLine());
  const menu = Menu.buildFromTemplate([
    { label: statusLine(), enabled: false },
    { type: 'separator' },
    { label: 'Disguise my voice', type: 'checkbox', checked: settings.maskOn, accelerator: SHORTCUT, click: () => setSettings({ maskOn: !settings.maskOn }) },
    {
      label: 'Tone',
      submenu: TONES.map((t) => ({ label: t.name + '  ·  ' + t.hint, type: 'radio', checked: settings.tone === t.id, click: () => setSettings({ tone: t.id }) })),
    },
    {
      label: 'When to run',
      submenu: [
        { label: 'Automatically, when an AI app uses the mic', type: 'radio', checked: settings.mode === 'auto', click: () => setSettings({ mode: 'auto' }) },
        { label: 'Always on', type: 'radio', checked: settings.mode === 'always', click: () => setSettings({ mode: 'always' }) },
      ],
    },
    { type: 'separator' },
    { label: 'Open VoxMask', click: showUi },
    { label: 'Quit VoxMask', click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
}

// ---------------- Settings changes ----------------
const ALLOWED_KEYS = new Set(['maskOn', 'mode', 'tone', 'fine', 'scramble', 'micId', 'startWithWindows', 'notify', 'setupDone']);
function setSettings(patch) {
  if (!patch || typeof patch !== 'object') return;
  for (const [k, v] of Object.entries(patch)) {
    if (!ALLOWED_KEYS.has(k)) continue;
    if (k === 'mode' && v !== 'auto' && v !== 'always') continue;
    if (k === 'tone' && !TONES.some((t) => t.id === v)) continue;
    if (k === 'fine') { settings.fine = Math.max(-6, Math.min(6, Number(v) || 0)); continue; }
    if (k === 'micId') { settings.micId = String(v || 'default'); continue; }
    settings[k] = !!v === v ? v : (typeof DEFAULTS[k] === 'boolean' ? !!v : v);
  }
  if ('startWithWindows' in patch) applyLoginItem();
  saveSettings();
  decide();
}

function setAgent(id, value) {
  if (typeof id !== 'string') return;
  const app0 = micApps.find((a) => a.id === id);
  const auto = app0 ? !!agents.knownAgent(app0) : false;
  const next = Object.assign({}, settings.agentOverrides);
  if (value === auto) delete next[id]; else next[id] = !!value;
  settings.agentOverrides = next;
  saveSettings();
  decide();
}

function applyLoginItem() {
  if (TEST || process.platform !== 'win32' || !app.isPackaged) return;
  try {
    app.setLoginItemSettings({ openAtLogin: !!settings.startWithWindows, args: ['--hidden'] });
  } catch (e) { /* ignore */ }
}

// ---------------- IPC ----------------
function fromWin(e, win) {
  return win && !win.isDestroyed() && e.sender === win.webContents;
}

ipcMain.on('engine:status', (e, st) => {
  if (!fromWin(e, engineWin) || !st || typeof st !== 'object') return;
  const prevCable = !!engineStatus.cable;
  const prevRunning = engineStatus.running;
  engineStatus = Object.assign({}, engineStatus, st);
  if (prevCable !== !!engineStatus.cable) decide();
  else {
    broadcast();
    if (prevRunning !== engineStatus.running) updateTray();
  }
});
ipcMain.on('engine:ready', (e) => {
  if (!fromWin(e, engineWin)) return;
  engineStatus.ready = true;
  pushEngine();
});
ipcMain.on('engine:level', (e, level) => {
  if (!fromWin(e, engineWin)) return;
  if (uiWin && !uiWin.isDestroyed() && uiWin.isVisible()) uiWin.webContents.send('level', Number(level) || 0);
});

ipcMain.handle('ui:get-state', (e) => (fromWin(e, uiWin) ? publicState() : null));
ipcMain.on('ui:set', (e, patch) => { if (fromWin(e, uiWin)) setSettings(patch); });
ipcMain.on('ui:set-agent', (e, id, value) => { if (fromWin(e, uiWin)) setAgent(id, !!value); });
ipcMain.on('ui:action', (e, action) => {
  if (!fromWin(e, uiWin)) return;
  switch (action) {
    case 'download-cable':
      shell.openExternal('https://vb-audio.com/Cable/');
      break;
    case 'open-volume-mixer':
      shell.openExternal('ms-settings:apps-volume');
      break;
    case 'open-sound-settings':
      shell.openExternal('ms-settings:sound');
      break;
    case 'recheck':
      if (engineWin && !engineWin.isDestroyed()) engineWin.webContents.send('engine:recheck');
      break;
    case 'quit':
      quitting = true;
      app.quit();
      break;
    default:
      break;
  }
});

// ---------------- App lifecycle ----------------
app.on('second-instance', showUi);
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', (e) => { /* keep running in the tray */ });

app.whenReady().then(() => {
  loadSettings();

  // Microphone/device access for our own windows only.
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, permission, cb) => cb(permission === 'media' || permission === 'speaker-selection'));
  ses.setPermissionCheckHandler((wc, permission) => permission === 'media' || permission === 'speaker-selection');

  createEngine();

  tray = new Tray(trayImage(false));
  tray.on('click', showUi);
  tray.on('double-click', showUi);
  updateTray();

  const fakeReg = process.env.VOXMASK_FAKE_REG;
  watcher = new MicWatcher(fakeReg ? { reader: async () => fs.readFileSync(fakeReg, 'utf8') } : undefined);
  watcher.on('change', (apps) => { micApps = apps; decide(); });
  watcher.on('error', () => { /* transient */ });
  watcher.start();

  try {
    globalShortcut.register(SHORTCUT, () => {
      setSettings({ maskOn: !settings.maskOn });
      showNotice(settings.maskOn ? 'Voice masking on' : 'Voice masking off', settings.maskOn ? 'Tone: ' + toneName() : 'AI apps hear your real voice.', settings.maskOn);
    });
  } catch (e) { /* shortcut taken */ }

  applyLoginItem();
  powerMonitor.on('resume', () => { if (engineWin && !engineWin.isDestroyed()) engineWin.webContents.send('engine:recheck'); });

  const hidden = process.argv.includes('--hidden');
  if (!hidden || !settings.setupDone) showUi();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (watcher) watcher.stop();
});
