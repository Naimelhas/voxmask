'use strict';
/* Which apps count as AI agents (auto masking) and which are call apps. */

const KNOWN_AGENTS = [
  { label: 'ChatGPT', re: /^chatgpt|openai\.chatgpt|^openai$/ },
  { label: 'Claude', re: /^claude$|^claude[ -]|anthropic/ },
  { label: 'Microsoft Copilot', re: /^microsoft\.copilot$|^copilot$|^m365copilot/ },
  { label: 'Perplexity', re: /perplexity/ },
  { label: 'Grok', re: /^grok|xai\.grok/ },
  { label: 'Gemini', re: /^gemini|google\.gemini/ },
  { label: 'DeepSeek', re: /deepseek/ },
  { label: 'Codex', re: /^codex/ },
  { label: 'Cursor', re: /^cursor$/ },
  { label: 'Windsurf', re: /^windsurf$/ },
  { label: 'Poe', re: /^poe$|quora\.poe/ },
  { label: 'Pi', re: /^pi\.ai|inflection/ },
  { label: 'Meta AI', re: /^meta ?ai$|facebook\.metaai/ },
  { label: 'Le Chat', re: /mistral|^le ?chat$/ },
  // Not an AI app: listed so the voice can be tested by recording it.
  // Pinned, so it shows in the list even before OBS has used the mic.
  { label: 'OBS Studio', re: /^obs(64|32)?$|^obs[ -]?studio/, kind: 'recorder', pin: { id: 'exe:obs64.exe', exe: 'obs64.exe' } },
];

const CALL_APPS = /zoom|teams|whatsapp|discord|slack|skype|webex|telegram|signal|messenger|facetime|gotomeeting|ringcentral|viber|wechat|jitsi|lync/;

function appKey(app) {
  return [app.name, app.exe, app.id.replace(/^(exe|pkg):/, '')].join(' ').toLowerCase();
}

function knownEntry(app) {
  const names = [app.name, String(app.exe || '').replace(/\.exe$/, ''), String(app.id || '').replace(/^(exe|pkg):/, '').replace(/\.exe$/, '')]
    .map((s) => String(s || '').toLowerCase());
  for (const a of KNOWN_AGENTS) if (names.some((n) => n && a.re.test(n))) return a;
  return null;
}

function knownAgent(app) {
  const a = knownEntry(app);
  return a ? a.label : null;
}

/** 'ai' for AI apps, or the entry's own kind (e.g. 'recorder' for OBS Studio). */
function knownKind(app) {
  const a = knownEntry(app);
  return a ? (a.kind || 'ai') : null;
}

/**
 * Placeholder rows for pinned apps that Windows hasn't logged on the mic yet,
 * so they can be switched on or off before their first use.
 */
function pinnedApps(seen) {
  const list = seen || [];
  return KNOWN_AGENTS
    .filter((a) => a.pin && !list.some((app) => knownAgent(app) === a.label))
    .map((a) => ({ id: a.pin.id, name: a.label, exe: a.pin.exe, path: '', packaged: false, active: false, last: 0, pinned: true }));
}

function isCallApp(app) {
  return CALL_APPS.test(appKey(app));
}

function isSelf(app) {
  return /voxmask/.test(appKey(app));
}

/** True when VoxMask should treat this app as an AI agent. */
function isAgent(app, overrides) {
  const o = overrides && overrides[app.id];
  if (o === true || o === false) return o;
  return !!knownAgent(app);
}

function displayName(app) {
  return knownAgent(app) || app.name;
}

module.exports = { KNOWN_AGENTS, knownAgent, knownKind, pinnedApps, isCallApp, isSelf, isAgent, displayName };
