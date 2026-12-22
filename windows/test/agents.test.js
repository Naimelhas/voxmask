'use strict';
const test = require('node:test');
const assert = require('node:assert');
const agents = require('../app/agents');
const { parseRegOutput } = require('../app/micwatch');

const KEY = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';

function reg(entries) {
  return entries.map(([sub, start, stop]) => [
    KEY + '\\' + sub,
    '    LastUsedTimeStart    REG_QWORD    ' + start,
    '    LastUsedTimeStop    REG_QWORD    ' + stop,
    '',
  ].join('\r\n')).join('\r\n');
}

test('OBS Studio (obs64 and obs32) is a known app, labelled and switched on by default', () => {
  const apps = parseRegOutput(reg([
    ['NonPackaged\\C:#Program Files#obs-studio#bin#64bit#obs64.exe', '0x1d9', '0x0'],
    ['NonPackaged\\C:#Program Files (x86)#obs-studio#bin#32bit#obs32.exe', '0x1d9', '0x1da'],
  ]));
  assert.strictEqual(apps.length, 2);
  for (const app of apps) {
    assert.strictEqual(agents.knownAgent(app), 'OBS Studio');
    assert.strictEqual(agents.displayName(app), 'OBS Studio');
    assert.strictEqual(agents.knownKind(app), 'recorder');
    assert.strictEqual(agents.isAgent(app, {}), true);
    assert.strictEqual(agents.isCallApp(app), false);
  }
  const obs64 = apps.find((a) => a.id === 'exe:obs64.exe');
  assert.ok(obs64 && obs64.active);
});

test('the OBS switch can turn it off and on', () => {
  const app = { id: 'exe:obs64.exe', name: 'obs64', exe: 'obs64.exe' };
  assert.strictEqual(agents.isAgent(app, { 'exe:obs64.exe': false }), false);
  assert.strictEqual(agents.isAgent(app, { 'exe:obs64.exe': true }), true);
});

test('OBS is pinned in the list until Windows logs it, then the real entry takes over', () => {
  const none = agents.pinnedApps([]);
  const pin = none.find((a) => a.name === 'OBS Studio');
  assert.ok(pin);
  assert.strictEqual(pin.id, 'exe:obs64.exe');
  assert.strictEqual(pin.active, false);
  assert.strictEqual(agents.isAgent(pin, {}), true);
  assert.strictEqual(agents.isAgent(pin, { 'exe:obs64.exe': false }), false);
  const seen = agents.pinnedApps([{ id: 'exe:obs64.exe', name: 'obs64', exe: 'obs64.exe' }]);
  assert.ok(!seen.some((a) => a.name === 'OBS Studio'));
});

test('look-alike names are not OBS', () => {
  for (const n of ['obsidian', 'jobs', 'obsolete']) {
    assert.strictEqual(agents.knownAgent({ id: 'exe:' + n + '.exe', name: n, exe: n + '.exe' }), null);
  }
});

test('existing AI apps and call apps are unchanged', () => {
  assert.strictEqual(agents.knownAgent({ id: 'pkg:openai.chatgpt-desktop', name: 'ChatGPT-Desktop', exe: '' }), 'ChatGPT');
  assert.strictEqual(agents.knownKind({ id: 'exe:claude.exe', name: 'claude', exe: 'claude.exe' }), 'ai');
  assert.strictEqual(agents.isCallApp({ id: 'exe:zoom.exe', name: 'Zoom', exe: 'zoom.exe' }), true);
  assert.strictEqual(agents.isAgent({ id: 'exe:zoom.exe', name: 'Zoom', exe: 'zoom.exe' }, {}), false);
});
