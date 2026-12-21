/*
 * Runs in the extension's isolated world. Reads settings from storage,
 * decides whether this site should be masked, and passes that to the page
 * hook (inject.js). Also relays the hook's live status to the background.
 */
(function () {
  'use strict';
  const S = globalThis.VoxMaskSites;
  const EVT_SETTINGS = 'voxmask:settings';
  const EVT_HELLO = 'voxmask:hello';
  const EVT_STATUS = 'voxmask:status';

  // Decisions follow the tab's top-level site, so an embedded frame on a
  // call site is never masked automatically.
  function topHost() {
    try {
      if (window.top === window) return location.hostname;
      const anc = location.ancestorOrigins;
      if (anc && anc.length) return new URL(anc[anc.length - 1]).hostname;
      return new URL(document.referrer).hostname;
    } catch (e) {
      return location.hostname;
    }
  }

  const host = S.normalizeHost(topHost());
  let current = null;

  function push() {
    if (!current) return;
    window.dispatchEvent(new CustomEvent(EVT_SETTINGS, { detail: JSON.stringify(current) }));
  }

  function compute(raw) {
    const s = S.withDefaults(raw);
    const d = S.decide(host, s);
    current = {
      active: d.active,
      tone: s.tone,
      fine: s.fine,
      scramble: s.scramble,
      toast: s.toast,
      blockSpeechApi: s.blockSpeechApi,
    };
    push();
  }

  window.addEventListener(EVT_HELLO, push);

  window.addEventListener(EVT_STATUS, (ev) => {
    let st;
    try { st = JSON.parse(ev.detail); } catch (e) { return; }
    try {
      chrome.runtime.sendMessage({ type: 'voxmask:frame-status', host, status: st }).catch(() => {});
    } catch (e) { /* extension reloaded */ }
  });

  chrome.storage.local.get(null).then(compute, () => compute({}));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    chrome.storage.local.get(null).then(compute);
  });
})();
