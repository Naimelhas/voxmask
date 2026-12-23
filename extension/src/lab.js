(function () {
  'use strict';
  const S = globalThis.VoxMaskSites;
  const E = globalThis.__voxmaskEngine;
  const $ = (id) => document.getElementById(id);
  const RECORD_SECONDS = 5;

  let settings = S.withDefaults({});
  let ctx = null;
  let sample = null; // AudioBuffer of the user's recording
  let player = null; // current AudioBufferSourceNode
  let playingTone = null;
  let monitor = null; // { stream, graph, source }

  function audio() {
    if (!ctx || ctx.state === 'closed') ctx = new AudioContext({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function showError(msg) {
    const el = $('micError');
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  function micErrorText(err) {
    if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
      return 'Microphone access was blocked. Click the camera/mic icon in the address bar, allow the microphone, and try again.';
    }
    if (err && err.name === 'NotFoundError') return 'No microphone was found. Plug one in and try again.';
    return 'Could not open the microphone: ' + (err && err.message ? err.message : err);
  }

  // ---------- Settings ----------
  function save(patch) {
    settings = S.withDefaults(Object.assign({}, settings, patch));
    render();
    return chrome.storage.local.set(patch);
  }

  function chip(text, onRemove, tag) {
    const li = document.createElement('li');
    li.className = 'chip' + (onRemove ? '' : ' static');
    const span = document.createElement('span');
    span.textContent = text;
    li.appendChild(span);
    if (tag) {
      const t = document.createElement('span');
      t.className = 'tag ' + tag;
      t.textContent = tag === 'on' ? 'Masked' : 'Not masked';
      li.appendChild(t);
    }
    if (onRemove) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Remove ' + text);
      b.textContent = '×';
      b.addEventListener('click', onRemove);
      li.appendChild(b);
    }
    return li;
  }

  function render() {
    $('master').checked = settings.enabled;
    $('masterText').textContent = settings.enabled ? 'On' : 'Paused';
    $('toast').checked = settings.toast;
    $('blockSpeech').checked = settings.blockSpeechApi;
    $('scramble').checked = settings.scramble;
    $('fine').value = String(settings.fine);
    $('fineVal').textContent = (settings.fine > 0 ? '+' : '') + settings.fine + ' st';
    for (const b of $('tones').children) b.setAttribute('aria-pressed', String(b.dataset.tone === settings.tone));

    const custom = $('customList');
    custom.replaceChildren(...settings.customSites.map((d) => chip(d, () => {
      save({ customSites: settings.customSites.filter((x) => x !== d) });
    })));
    const ov = $('overrideList');
    ov.replaceChildren(...Object.entries(settings.overrides).map(([h, v]) => chip(h, () => {
      const next = Object.assign({}, settings.overrides);
      delete next[h];
      save({ overrides: next });
    }, v === 'on' ? 'on' : 'off')));

    if (monitor) monitor.graph.update({ tone: settings.tone, fine: settings.fine, scramble: settings.scramble });
  }

  function buildStatic() {
    $('aiList').replaceChildren(...S.AI_SITES.map((d) => chip(d)));
    $('callList').replaceChildren(...S.CALL_SITES.map((d) => chip(d)));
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
      b.addEventListener('click', () => {
        save({ tone: t.id });
        if (sample) playTone(t.id);
      });
      $('tones').appendChild(b);
    }
  }

  // ---------- Recording ----------
  let recording = false;
  async function record() {
    if (recording) return;
    showError('');
    stopPlayback();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      showError(micErrorText(err));
      return;
    }
    recording = true;
    const ac = audio();
    const src = ac.createMediaStreamSource(stream);
    const analyser = ac.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    const tbuf = new Float32Array(analyser.fftSize);
    let peak = 0;
    let metering = true;
    const meter = () => {
      if (!metering) return;
      analyser.getFloatTimeDomainData(tbuf);
      let m = 0;
      for (let i = 0; i < tbuf.length; i++) m = Math.max(m, Math.abs(tbuf[i]));
      peak = Math.max(m, peak * 0.85);
      $('meter').style.width = Math.min(100, peak * 140) + '%';
      requestAnimationFrame(meter);
    };
    requestAnimationFrame(meter);

    const recorder = new MediaRecorder(stream);
    const parts = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
    const stopped = new Promise((r) => { recorder.onstop = r; });
    recorder.start();

    const btn = $('recBtn');
    btn.classList.add('recording');
    btn.disabled = true;
    for (let s = RECORD_SECONDS; s > 0; s--) {
      $('recLabel').textContent = 'Recording… ' + s;
      await new Promise((r) => setTimeout(r, 1000));
    }
    recorder.stop();
    await stopped;
    metering = false;
    src.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    $('meter').style.width = '0%';

    let buf;
    try {
      const decoded = await ac.decodeAudioData(await new Blob(parts).arrayBuffer());
      buf = ac.createBuffer(1, decoded.length, decoded.sampleRate);
      buf.copyToChannel(decoded.getChannelData(0), 0);
    } catch (err) {
      recording = false;
      btn.classList.remove('recording');
      btn.disabled = false;
      $('recLabel').textContent = 'Record again';
      showError('Could not read the recording. Please try again.');
      return;
    }
    const data = buf.getChannelData(0);
    // Normalise quiet recordings so playback is comfortable.
    let max = 0;
    for (let i = 0; i < data.length; i++) max = Math.max(max, Math.abs(data[i]));
    if (max > 0.001 && max < 0.5) for (let i = 0; i < data.length; i++) data[i] *= 0.5 / max;

    sample = buf;
    renderCache.clear();
    recording = false;
    btn.classList.remove('recording');
    btn.disabled = false;
    $('recLabel').textContent = 'Record again';
    $('playOriginal').disabled = false;
    $('recHint').textContent = max < 0.01
      ? 'That was very quiet. Check your microphone and try again.'
      : 'Now click any tone to hear yourself in it.';
    playTone(settings.tone);
  }

  // ---------- Playback ----------
  const renderCache = new Map();
  async function renderTone(toneId) {
    const key = [toneId, settings.fine, settings.scramble].join('|');
    if (renderCache.has(key)) return renderCache.get(key);
    const sr = sample.sampleRate;
    const off = new OfflineAudioContext(1, sample.length + Math.round(0.25 * sr), sr);
    const src = off.createBufferSource();
    src.buffer = sample;
    E.createVoiceGraph(off, src, off.destination, { active: true, tone: toneId, fine: settings.fine, scramble: settings.scramble });
    src.start(0.05);
    const out = await off.startRendering();
    renderCache.set(key, out);
    return out;
  }

  function stopPlayback() {
    if (player) {
      try { player.stop(); } catch (e) { /* ignore */ }
      player = null;
    }
    playingTone = null;
    for (const b of $('tones').children) b.classList.remove('playing');
  }

  function play(buffer, toneId) {
    stopPlayback();
    const ac = audio();
    const node = ac.createBufferSource();
    node.buffer = buffer;
    node.connect(ac.destination);
    node.onended = () => { if (player === node) stopPlayback(); };
    node.start();
    player = node;
    playingTone = toneId;
    for (const b of $('tones').children) b.classList.toggle('playing', b.dataset.tone === toneId);
  }

  async function playTone(toneId) {
    if (!sample) return;
    try {
      play(await renderTone(toneId), toneId);
    } catch (err) {
      showError('Could not render the preview: ' + err.message);
    }
  }

  // ---------- Live monitor ----------
  async function setMonitor(on) {
    showError('');
    if (!on) {
      if (monitor) {
        monitor.graph.dispose();
        monitor.source.disconnect();
        monitor.stream.getTracks().forEach((t) => t.stop());
        monitor = null;
      }
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      $('monitor').checked = false;
      showError(micErrorText(err));
      return;
    }
    stopPlayback();
    const ac = audio();
    const source = ac.createMediaStreamSource(stream);
    const graph = E.createVoiceGraph(ac, source, ac.destination, {
      active: true, tone: settings.tone, fine: settings.fine, scramble: settings.scramble,
    });
    monitor = { stream, graph, source };
  }

  // ---------- Wire up ----------
  async function init() {
    if (new URLSearchParams(location.search).get('welcome')) $('welcome').hidden = false;
    buildStatic();
    settings = S.withDefaults(await chrome.storage.local.get(null));
    render();

    $('master').addEventListener('change', (e) => save({ enabled: e.target.checked }));
    $('toast').addEventListener('change', (e) => save({ toast: e.target.checked }));
    $('blockSpeech').addEventListener('change', (e) => save({ blockSpeechApi: e.target.checked }));
    $('scramble').addEventListener('change', (e) => {
      save({ scramble: e.target.checked });
      if (sample && playingTone) playTone(playingTone);
    });
    let fineTimer;
    $('fine').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('fineVal').textContent = (v > 0 ? '+' : '') + v + ' st';
      clearTimeout(fineTimer);
      fineTimer = setTimeout(() => {
        save({ fine: v });
        if (sample) playTone(settings.tone);
      }, 200);
    });
    $('recBtn').addEventListener('click', record);
    $('playOriginal').addEventListener('click', () => sample && play(sample, null));
    $('monitor').addEventListener('change', (e) => setMonitor(e.target.checked));

    $('addSite').addEventListener('submit', (e) => {
      e.preventDefault();
      let v = $('siteInput').value.trim();
      try { if (/^[a-z]+:\/\//i.test(v)) v = new URL(v).hostname; } catch (err) { /* keep raw */ }
      v = S.normalizeHost(v.split('/')[0]);
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v)) {
        $('siteInput').setCustomValidity('Enter a domain like example.com');
        $('siteInput').reportValidity();
        return;
      }
      $('siteInput').setCustomValidity('');
      if (!settings.customSites.includes(v)) save({ customSites: settings.customSites.concat(v) });
      $('siteInput').value = '';
    });
    $('siteInput').addEventListener('input', () => $('siteInput').setCustomValidity(''));

    chrome.storage.onChanged.addListener(async (changes, area) => {
      if (area !== 'local') return;
      settings = S.withDefaults(await chrome.storage.local.get(null));
      render();
    });
    if (location.hash === '#test') $('recBtn').focus();
  }

  init();
})();
