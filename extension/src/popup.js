(function () {
  'use strict';
  const S = globalThis.VoxMaskSites;
  const E = globalThis.__voxmaskEngine;
  const $ = (id) => document.getElementById(id);

  let settings = S.withDefaults({});
  let tab = null;
  let host = '';
  let tabStatus = {};

  function render() {
    const enabled = settings.enabled;
    document.body.classList.toggle('off', !enabled);
    $('master').checked = enabled;
    $('masterLabel').textContent = enabled ? 'Protecting your voice' : 'Paused everywhere';

    // Site card
    const pill = $('statePill');
    const note = $('siteNote');
    const toggle = $('siteToggle');
    pill.className = 'pill';
    if (!host) {
      $('host').textContent = 'This page';
      pill.textContent = 'Not available here';
      note.textContent = 'Open a website such as chatgpt.com or claude.ai to use VoxMask.';
      toggle.checked = false;
      toggle.disabled = true;
    } else {
      $('host').textContent = host;
      const d = S.decide(host, settings);
      toggle.disabled = !enabled;
      toggle.checked = d.active;
      let text;
      let cls = '';
      let msg = '';
      if (!enabled) {
        text = 'Paused';
        msg = 'Turn VoxMask back on with the switch at the top.';
      } else if (d.active && tabStatus.masking) {
        text = 'Masking your mic';
        cls = 'live';
        msg = 'Your voice is being disguised right now.';
      } else if (d.active) {
        text = 'Ready';
        cls = 'ready';
        msg = d.reason === 'auto'
          ? 'AI site detected. Masking starts by itself when you use the mic here.'
          : 'You turned masking on for this site. It starts when you use the mic.';
        if (tabStatus.restartHint) {
          cls = 'warn';
          text = 'Restart the mic';
          msg = 'The mic was already open. Turn it off and on in the page to start masking.';
        }
      } else if (d.kind === 'call' && d.reason !== 'manual-off') {
        text = 'Call app · untouched';
        msg = 'Calls with people are never changed automatically. Use the switch if you want masking here.';
      } else if (d.reason === 'manual-off') {
        text = 'Off on this site';
        msg = d.kind === 'ai' ? 'You turned masking off here. Your real voice is used.' : '';
      } else {
        text = 'Not an AI site';
        msg = 'Use the switch to mask your voice on this site too.';
      }
      if (tabStatus.speechApiUsed && d.active && enabled) {
        cls = 'warn';
        msg = 'This page used the browser\'s own speech recognition, which VoxMask cannot mask. You can block it in settings.';
      }
      pill.textContent = text;
      if (cls) pill.classList.add(cls);
      note.textContent = msg;
    }

    // Tones
    for (const btn of $('tones').children) {
      btn.setAttribute('aria-pressed', String(btn.dataset.tone === settings.tone));
    }
    $('fine').value = String(settings.fine);
    $('fineVal').textContent = formatFine(settings.fine);
    $('scramble').checked = settings.scramble;
  }

  function formatFine(v) {
    const n = Number(v) || 0;
    if (n === 0) return '0 semitones';
    return (n > 0 ? '+' : '−') + Math.abs(n) + ' semitone' + (Math.abs(n) === 1 ? '' : 's');
  }

  function save(patch) {
    settings = S.withDefaults(Object.assign({}, settings, patch));
    render();
    return chrome.storage.local.set(patch);
  }

  function buildTones() {
    const wrap = $('tones');
    for (const t of E.TONES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tone';
      b.dataset.tone = t.id;
      const n = document.createElement('span');
      n.className = 'tn';
      n.textContent = t.name;
      const h = document.createElement('span');
      h.className = 'th';
      h.textContent = t.hint;
      const ic = globalThis.__voxmaskToneIcon ? globalThis.__voxmaskToneIcon(t.id) : null;
      if (ic) b.append(ic);
      b.append(n, h);
      b.addEventListener('click', () => save({ tone: t.id }));
      wrap.appendChild(b);
    }
  }

  async function refreshTabStatus() {
    if (!tab) return;
    try {
      tabStatus = (await chrome.runtime.sendMessage({ type: 'voxmask:get-tab-status', tabId: tab.id })) || {};
    } catch (e) {
      tabStatus = {};
    }
    render();
  }

  async function init() {
    buildTones();
    settings = S.withDefaults(await chrome.storage.local.get(null));
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      const u = new URL(tab.url);
      if (/^https?:$/.test(u.protocol)) host = S.normalizeHost(u.hostname);
    } catch (e) { host = ''; }
    render();
    refreshTabStatus();
    setInterval(refreshTabStatus, 1000);

    $('master').addEventListener('change', (e) => save({ enabled: e.target.checked }));
    $('siteToggle').addEventListener('change', (e) => {
      save({ overrides: S.setSiteChoice(settings, host, e.target.checked) });
    });
    let fineTimer;
    $('fine').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('fineVal').textContent = formatFine(v);
      clearTimeout(fineTimer);
      fineTimer = setTimeout(() => save({ fine: v }), 120);
    });
    $('scramble').addEventListener('change', (e) => save({ scramble: e.target.checked }));
    $('openLab').addEventListener('click', () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/lab.html') });
      window.close();
    });
    $('previewBtn').addEventListener('click', () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/lab.html#test') });
      window.close();
    });
    chrome.storage.onChanged.addListener(async (changes, area) => {
      if (area !== 'local') return;
      settings = S.withDefaults(await chrome.storage.local.get(null));
      render();
    });
  }

  init();
})();
