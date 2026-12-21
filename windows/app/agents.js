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
];

const CALL_APPS = /zoom|teams|whatsapp|discord|slack|skype|webex|telegram|signal|messenger|facetime|gotomeeting|ringcentral|viber|wechat|jitsi|lync/;

function appKey(app) {
  return [app.name, app.exe, app.id.replace(/^(exe|pkg):/, '')].join(' ').toLowerCase();
}

function knownAgent(app) {
  const names = [app.name, app.exe.replace(/\.exe$/, ''), app.id.replace(/^(exe|pkg):/, '').replace(/\.exe$/, '')]
    .map((s) => String(s || '').toLowerCase());
  for (const a of KNOWN_AGENTS) if (names.some((n) => n && a.re.test(n))) return a.label;
  return null;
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

module.exports = { KNOWN_AGENTS, knownAgent, isCallApp, isSelf, isAgent, displayName };
