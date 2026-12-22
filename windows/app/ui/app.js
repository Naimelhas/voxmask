'use strict';
(function () {
  const E = globalThis.__voxmaskEngine;
  const vox = globalThis.vox;
  const $ = (id) => document.getElementById(id);
  let state = null;

  // ---------- Rendering ----------
  function render() {
    if (!state) return;
    const s = state.settings;
    const eng = state.engine || {};

    // Hero
    const orb = $('orb');
    orb.className = 'orb';
    let title;
    let sub;
    let action = '';
    if (!state.platformOk) {
      title = 'Windows only';
      sub = 'The VoxMask desktop app works on Windows 10 and 11.';
      orb.classList.add('warn');
    } else if (!state.cableFound) {
      title = 'Finish setup';
      sub = 'Install the free virtual mic so VoxMask can pass your masked voice to AI apps.';
      orb.classList.add('warn');
      action = 'Finish setup';
    } else if (eng.error) {
      title = 'Microphone problem';
      sub = eng.error;
      orb.classList.add('warn');
    } else if (state.running && s.maskOn) {
      title = 'Masking your voice' + (state.activeAgents.length ? ' for ' + state.activeAgents.join(', ') : '');
      sub = 'Tone: ' + toneName(s.tone) + (eng.micLabel ? ' · ' + cleanLabel(eng.micLabel) : '');
      orb.classList.add('live');
    } else if (state.running) {
      title = 'Real voice' + (state.activeAgents.length ? ' for ' + state.activeAgents.join(', ') : '');
      sub = 'Masking is off. AI apps hear your normal voice.';
      orb.classList.add('real');
    } else {
      title = 'Ready';
      sub = 'Starts by itself when ChatGPT, Claude or another AI app uses the mic. Calls stay untouched.';
      orb.classList.add('wait');
    }
    $('heroTitle').textContent = title;
    $('heroSub').textContent = sub;
    $('heroAction').hidden = !action;
    $('heroAction').textContent = action;
    $('maskOn').checked = s.maskOn;
    $('maskSub').textContent = s.maskOn ? 'AI apps hear a masked voice.' : 'Off: AI apps hear your real voice.';
    if (!state.running) setLevel(0);

    // Voice
    for (const b of $('tones').children) b.setAttribute('aria-pressed', String(b.dataset.tone === s.tone));
    if (document.activeElement !== $('fine')) $('fine').value = String(s.fine);
    $('fineVal').textContent = fmtFine(s.fine);
    $('scramble').checked = s.scramble;

    // Apps
    renderApps();

    // Settings
    for (const b of document.querySelectorAll('.seg button')) b.setAttribute('aria-checked', String(b.dataset.mode === s.mode));
    $('modeHint').textContent = s.mode === 'auto'
      ? 'Uses your mic only while an AI app is listening.'
      : 'Keeps the virtual mic fed all the time, for apps VoxMask can\'t detect.';
    renderMics();
    $('startWithWindows').checked = s.startWithWindows;
    $('notify').checked = s.notify;
    $('shortcut').replaceChildren(...state.shortcut.split('+').map((k) => { const el = document.createElement('kbd'); el.textContent = k; return el; }));
    $('version').textContent = 'VoxMask ' + state.version;

    // Setup
    $('step1').classList.toggle('done', state.cableFound);
    $('cableStatus').textContent = state.cableFound ? 'Virtual mic found' : 'Not found yet';
    $('cableStatus').className = 'status ' + (state.cableFound ? 'ok' : 'bad');
    const routed = state.apps.some((a) => a.agent && !a.pinned);
    $('step3').classList.toggle('done', routed);
    if (!s.setupDone && !setupDismissed) $('setup').hidden = false;
  }

  let setupDismissed = false;

  function cleanLabel(l) {
    return String(l).replace(/^(Default|Communications) - /, '').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '');
  }

  function toneName(id) {
    const t = E.TONES.find((x) => x.id === id);
    return t ? t.name : id;
  }

  function fmtFine(v) {
    const n = Number(v) || 0;
    return n === 0 ? '0 st' : (n > 0 ? '+' : '−') + Math.abs(n) + ' st';
  }

  function renderApps() {
    const ul = $('apps');
    const items = state.apps.map((a) => {
      const li = document.createElement('li');
      li.className = 'app' + (a.agent ? ' agent' : '');
      const ic = document.createElement('div');
      ic.className = 'ic';
      ic.textContent = (a.name || '?').trim().charAt(0).toUpperCase();
      const nm = document.createElement('div');
      nm.className = 'nm';
      const b = document.createElement('b');
      b.textContent = a.name;
      const sp = document.createElement('span');
      if (a.active) {
        const dot = document.createElement('span');
        dot.className = 'live-dot';
        dot.textContent = '● Using the mic now · ';
        sp.appendChild(dot);
      }
      if (a.pinned) sp.appendChild(document.createTextNode('Not seen on the mic yet · '));
      const kind = a.kind === 'recorder' ? 'Recording app' : a.agent ? 'AI app' : a.call ? 'Call app' : 'Not an AI app';
      sp.appendChild(document.createTextNode(kind + (a.agent ? ': masked automatically' : ': untouched')));
      nm.append(b, sp);
      const sw = document.createElement('label');
      sw.className = 'switch';
      sw.title = 'Treat as an AI app';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = a.agent;
      input.setAttribute('aria-label', 'Treat ' + a.name + ' as an AI app');
      input.addEventListener('change', () => vox.send('ui:set-agent', a.id, input.checked));
      const tr = document.createElement('span');
      tr.className = 'track';
      sw.append(input, tr);
      li.append(ic, nm, sw);
      return li;
    });
    ul.replaceChildren(...items);
  }

  function renderMics() {
    const sel = $('mic');
    const mics = (state.engine && state.engine.mics) || [];
    const opts = [{ id: 'default', label: 'Windows default microphone' }].concat(mics.map((m) => ({ id: m.id, label: cleanLabel(m.label) })));
    const sig = opts.map((o) => o.id + o.label).join('|');
    if (sel.dataset.sig !== sig) {
      sel.replaceChildren(...opts.map((o) => { const el = document.createElement('option'); el.value = o.id; el.textContent = o.label; return el; }));
      sel.dataset.sig = sig;
    }
    sel.value = opts.some((o) => o.id === state.settings.micId) ? state.settings.micId : 'default';
  }

  function setLevel(v) {
    $('meter').style.width = Math.round(Math.min(1, v) * 100) + '%';
  }

  // ---------- Voice lab ----------
  let ctx = null;
  let sample = null;
  let player = null;
  const cache = new Map();

  function audio() {
    if (!ctx || ctx.state === 'closed') ctx = new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  async function record() {
    const btn = $('recBtn');
    if (btn.disabled) return;
    stopPlay();
    const audioC = { echoCancellation: true, noiseSuppression: true };
    const micId = state && state.settings.micId;
    const mics = (state && state.engine && state.engine.mics) || [];
    if (micId && micId !== 'default' && mics.some((m) => m.id === micId)) audioC.deviceId = { exact: micId };
    else if (state && state.engine && state.engine.defaultMicIsCable && mics[0]) audioC.deviceId = { exact: mics[0].id };
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioC });
    } catch (err) {
      $('labHint').textContent = 'Could not open the microphone. Check Windows microphone privacy settings.';
      return;
    }
    btn.disabled = true;
    btn.classList.add('recording');
    const rec = new MediaRecorder(stream);
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
    const done = new Promise((r) => { rec.onstop = r; });
    rec.start();
    for (let i = 5; i > 0; i--) {
      $('recLabel').textContent = 'Recording… ' + i;
      await new Promise((r) => setTimeout(r, 1000));
    }
    rec.stop();
    await done;
    stream.getTracks().forEach((t) => t.stop());
    btn.disabled = false;
    btn.classList.remove('recording');
    $('recLabel').textContent = 'Record again';
    try {
      const ac = audio();
      const dec = await ac.decodeAudioData(await new Blob(parts).arrayBuffer());
      const buf = ac.createBuffer(1, dec.length, dec.sampleRate);
      const d = dec.getChannelData(0).slice();
      let max = 0;
      for (let i = 0; i < d.length; i++) max = Math.max(max, Math.abs(d[i]));
      if (max > 0.001 && max < 0.5) for (let i = 0; i < d.length; i++) d[i] *= 0.5 / max;
      buf.copyToChannel(d, 0);
      sample = buf;
      cache.clear();
      $('playReal').hidden = false;
      $('labHint').textContent = max < 0.01 ? 'That was very quiet. Check your microphone and try again.' : 'Click any tone to hear yourself in it.';
      playTone(state.settings.tone);
    } catch (err) {
      $('labHint').textContent = 'Could not read the recording. Please try again.';
    }
  }

  async function renderTone(id) {
    const s = state.settings;
    const key = [id, s.fine, s.scramble].join('|');
    if (cache.has(key)) return cache.get(key);
    const off = new OfflineAudioContext(1, sample.length + Math.round(0.25 * sample.sampleRate), sample.sampleRate);
    const src = off.createBufferSource();
    src.buffer = sample;
    E.createVoiceGraph(off, src, off.destination, { active: true, tone: id, fine: s.fine, scramble: s.scramble });
    src.start(0.05);
    const out = await off.startRendering();
    cache.set(key, out);
    return out;
  }

  function stopPlay() {
    if (player) { try { player.stop(); } catch (e) { /* ignore */ } }
    player = null;
    for (const b of $('tones').children) b.classList.remove('playing');
  }

  function play(buf, id) {
    stopPlay();
    const ac = audio();
    const n = ac.createBufferSource();
    n.buffer = buf;
    n.connect(ac.destination);
    n.onended = () => { if (player === n) stopPlay(); };
    n.start();
    player = n;
    for (const b of $('tones').children) b.classList.toggle('playing', b.dataset.tone === id);
  }

  async function playTone(id) {
    if (!sample) return;
    play(await renderTone(id), id);
  }

  // ---------- Wiring ----------
  function set(patch) {
    if (state) Object.assign(state.settings, patch);
    vox.send('ui:set', patch);
    render();
  }

  function build() {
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
      b.append(n, h);
      b.addEventListener('click', () => {
        set({ tone: t.id });
        if (sample) playTone(t.id);
      });
      $('tones').appendChild(b);
    }
    for (const tab of document.querySelectorAll('.tab')) {
      tab.addEventListener('click', () => {
        for (const t of document.querySelectorAll('.tab')) t.setAttribute('aria-selected', String(t === tab));
        for (const p of document.querySelectorAll('.panel')) p.hidden = p.dataset.panel !== tab.dataset.tab;
      });
    }
    $('maskOn').addEventListener('change', (e) => set({ maskOn: e.target.checked }));
    $('scramble').addEventListener('change', (e) => { set({ scramble: e.target.checked }); });
    let fineTimer;
    $('fine').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('fineVal').textContent = fmtFine(v);
      clearTimeout(fineTimer);
      fineTimer = setTimeout(() => {
        set({ fine: v });
        if (sample) playTone(state.settings.tone);
      }, 150);
    });
    for (const b of document.querySelectorAll('.seg button')) b.addEventListener('click', () => set({ mode: b.dataset.mode }));
    $('mic').addEventListener('change', (e) => set({ micId: e.target.value }));
    $('startWithWindows').addEventListener('change', (e) => set({ startWithWindows: e.target.checked }));
    $('notify').addEventListener('change', (e) => set({ notify: e.target.checked }));
    $('recBtn').addEventListener('click', record);
    $('playReal').addEventListener('click', () => sample && play(sample, null));
    $('openMixer').addEventListener('click', () => vox.send('ui:action', 'open-volume-mixer'));
    $('mixer2').addEventListener('click', () => vox.send('ui:action', 'open-volume-mixer'));
    $('dlCable').addEventListener('click', () => vox.send('ui:action', 'download-cable'));
    $('recheck').addEventListener('click', () => {
      $('cableStatus').textContent = 'Checking…';
      vox.send('ui:action', 'recheck');
    });
    $('heroAction').addEventListener('click', () => { $('setup').hidden = false; });
    $('openSetup').addEventListener('click', () => { $('setup').hidden = false; });
    $('setupDone').addEventListener('click', () => {
      setupDismissed = true;
      $('setup').hidden = true;
      set({ setupDone: true });
    });
    $('quit').addEventListener('click', () => vox.send('ui:action', 'quit'));
  }

  build();
  vox.on('state', (st) => { state = st; render(); });
  vox.on('level', (v) => setLevel(v));
  vox.getState().then((st) => { state = st; render(); });
})();
