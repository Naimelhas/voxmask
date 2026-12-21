/*
 * Site lists shared by the background worker, popup, settings page and the
 * per-page bridge. A host matches a domain if it equals it or is a subdomain.
 */
(function (root) {
  'use strict';

  // AI assistants and voice agents: VoxMask turns on automatically here.
  const AI_SITES = [
    'chatgpt.com', 'chat.openai.com', 'platform.openai.com', 'sora.com',
    'claude.ai',
    'gemini.google.com', 'aistudio.google.com', 'notebooklm.google.com',
    'copilot.microsoft.com', 'copilot.cloud.microsoft',
    'grok.com',
    'perplexity.ai',
    'meta.ai',
    'pi.ai',
    'character.ai',
    'chat.deepseek.com',
    'chat.mistral.ai',
    'poe.com',
    'you.com',
    'kimi.com', 'kimi.moonshot.cn',
    'chat.qwen.ai',
    'huggingface.co',
    'sesame.com',
    'hume.ai',
    'elevenlabs.io',
    'vapi.ai',
    'retellai.com',
    'bland.ai',
    'play.ai',
    'manus.im',
  ];

  // Calls and meetings with people: never changed automatically.
  const CALL_SITES = [
    'meet.google.com', 'zoom.us', 'zoom.com', 'app.zoom.us',
    'teams.microsoft.com', 'teams.live.com', 'teams.cloud.microsoft',
    'web.whatsapp.com', 'discord.com', 'app.slack.com', 'slack.com',
    'whereby.com', 'webex.com', 'meet.jit.si', '8x8.vc',
    'messenger.com', 'facebook.com', 'instagram.com', 'web.telegram.org',
    'web.skype.com', 'skype.com', 'gather.town', 'riverside.fm',
    'streamyard.com', 'around.co', 'app.gotomeeting.com', 'meet.goto.com',
    'signal.org', 'x.com', 'linkedin.com',
  ];

  function normalizeHost(host) {
    return String(host || '').trim().toLowerCase().replace(/^\*\./, '').replace(/^www\./, '').replace(/\.$/, '');
  }

  function matches(host, list) {
    const h = normalizeHost(host);
    if (!h) return false;
    return list.some((d) => {
      const dom = normalizeHost(d);
      return dom && (h === dom || h.endsWith('.' + dom));
    });
  }

  const DEFAULT_SETTINGS = {
    enabled: true, // master switch
    tone: 'shadow',
    fine: 0, // semitones, -6..6
    scramble: true, // subtle random pitch drift
    toast: true, // small on-page notice when masking starts
    blockSpeechApi: false, // block browser speech recognition on masked sites
    customSites: [], // extra hosts the user treats as AI sites
    overrides: {}, // host -> 'on' | 'off' (manual choice per site)
  };

  function withDefaults(s) {
    const out = Object.assign({}, DEFAULT_SETTINGS, s || {});
    out.customSites = Array.isArray(out.customSites) ? out.customSites : [];
    out.overrides = out.overrides && typeof out.overrides === 'object' ? out.overrides : {};
    return out;
  }

  /**
   * Decide what VoxMask does on a site.
   * Returns { active, kind, reason } where kind is 'ai' | 'call' | 'other'
   * and reason is 'auto' | 'manual-on' | 'manual-off' | 'disabled' | 'not-ai'.
   */
  function decide(host, rawSettings) {
    const s = withDefaults(rawSettings);
    const h = normalizeHost(host);
    const isAi = matches(h, AI_SITES) || matches(h, s.customSites);
    const isCall = !isAi && matches(h, CALL_SITES);
    const kind = isAi ? 'ai' : isCall ? 'call' : 'other';
    if (!s.enabled) return { active: false, kind, reason: 'disabled' };
    const o = s.overrides[h];
    if (o === 'on') return { active: true, kind, reason: 'manual-on' };
    if (o === 'off') return { active: false, kind, reason: 'manual-off' };
    if (isAi) return { active: true, kind, reason: 'auto' };
    return { active: false, kind, reason: 'not-ai' };
  }

  /** Returns a new overrides object with masking set on/off for `host`. */
  function setSiteChoice(rawSettings, host, on) {
    const s = withDefaults(rawSettings);
    const h = normalizeHost(host);
    const overrides = Object.assign({}, s.overrides);
    delete overrides[h];
    const auto = decide(h, Object.assign({}, s, { enabled: true, overrides: {} })).active;
    if (auto !== !!on) overrides[h] = on ? 'on' : 'off';
    return overrides;
  }

  root.VoxMaskSites = { AI_SITES, CALL_SITES, DEFAULT_SETTINGS, normalizeHost, matches, withDefaults, decide, setSiteChoice };
})(typeof globalThis !== 'undefined' ? globalThis : self);
