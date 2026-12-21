'use strict';
/*
 * Hidden audio process: real microphone -> voice engine -> virtual cable.
 * Main process tells it when to run; it reports devices and status back.
 */
(function () {
  const E = globalThis.__voxmaskEngine;
  const vox = globalThis.vox;

  let cfg = { run: false, active: true, tone: 'shadow', fine: 0, scramble: true, micId: 'default', test: false };
  let devices = { cable: null, mics: [], defaultLabel: '', defaultIsCable: false };
  let live = null; // { stream, ctx, src, graph, out, analyser, micId, sinkId, levelTimer }
  let lastError = '';
  let queue = Promise.resolve();
  let retryTimer = null;

  const isCableCapture = (d) => /cable output|vb-audio|virtual cable/i.test(d.label || '');
  const isCableRender = (d) => /cable input|vb-audio virtual cable/i.test(d.label || '') && !/16ch|cable-[a-d]/i.test(d.label || '');

  function report() {
    vox.send('engine:status', {
      ready: true,
      running: !!live,
      cable: devices.cable,
      mics: devices.mics,
      micLabel: live ? live.micLabel : '',
      defaultMicIsCable: devices.defaultIsCable,
      error: lastError,
    });
  }

  async function scanDevices() {
    let list = [];
    try { list = await navigator.mediaDevices.enumerateDevices(); } catch (e) { list = []; }
    const outs = list.filter((d) => d.kind === 'audiooutput');
    const ins = list.filter((d) => d.kind === 'audioinput');
    const cable = outs.find((d) => isCableRender(d) && d.deviceId !== 'default' && d.deviceId !== 'communications')
      || outs.find((d) => isCableRender(d));
    const def = ins.find((d) => d.deviceId === 'default');
    devices = {
      cable: cable ? { id: cable.deviceId, label: cable.label } : null,
      mics: ins
        .filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications' && !isCableCapture(d))
        .map((d) => ({ id: d.deviceId, label: d.label || 'Microphone' })),
      defaultLabel: def ? def.label : '',
      defaultIsCable: def ? isCableCapture(def) : false,
    };
  }

  function pickMic() {
    if (cfg.micId && cfg.micId !== 'default' && devices.mics.some((m) => m.id === cfg.micId)) return cfg.micId;
    if (!devices.defaultIsCable) return 'default';
    return devices.mics.length ? devices.mics[0].id : 'default';
  }

  async function startLive(micId, sinkId) {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
    if (micId !== 'default') audio.deviceId = { exact: micId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    let ctx;
    try {
      ctx = new AudioContext(sinkId ? { latencyHint: 'interactive', sinkId } : { latencyHint: 'interactive' });
    } catch (e) {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      if (sinkId && ctx.setSinkId) await ctx.setSinkId(sinkId);
    }
    if (sinkId && ctx.sinkId !== sinkId && ctx.setSinkId) await ctx.setSinkId(sinkId);
    if (ctx.state !== 'running') await ctx.resume().catch(() => {});

    const src = ctx.createMediaStreamSource(stream);
    const out = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    out.connect(ctx.destination);
    out.connect(analyser);
    const graph = E.createVoiceGraph(ctx, src, out, {
      active: cfg.active, tone: cfg.tone, fine: cfg.fine, scramble: cfg.scramble,
    });
    const track = stream.getAudioTracks()[0];
    const buf = new Float32Array(analyser.fftSize);
    const levelTimer = setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let s = 0;
      for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      vox.send('engine:level', Math.min(1, Math.sqrt(s / buf.length) * 4));
    }, 100);
    live = { stream, ctx, src, graph, out, analyser, micId, sinkId, levelTimer, micLabel: track ? track.label : '' };
    if (cfg.test) globalThis.__voxDebug = live;
    if (track) {
      track.addEventListener('ended', () => {
        // Microphone unplugged or taken away: rebuild with whatever is available.
        schedule(async () => { await teardown(); await scanDevices(); });
        schedule(apply);
      });
    }
  }

  async function teardown() {
    if (!live) return;
    const l = live;
    live = null;
    clearInterval(l.levelTimer);
    try { l.graph.dispose(); } catch (e) { /* ignore */ }
    try { l.src.disconnect(); } catch (e) { /* ignore */ }
    try { l.out.disconnect(); } catch (e) { /* ignore */ }
    l.stream.getTracks().forEach((t) => t.stop());
    try { await l.ctx.close(); } catch (e) { /* ignore */ }
    vox.send('engine:level', 0);
  }

  async function apply() {
    clearTimeout(retryTimer);
    const canRun = cfg.run && (devices.cable || cfg.test);
    if (!canRun) {
      await teardown();
      lastError = '';
      report();
      return;
    }
    const micId = pickMic();
    const sinkId = devices.cable ? devices.cable.id : '';
    if (live && (live.micId !== micId || live.sinkId !== sinkId)) await teardown();
    if (!live) {
      try {
        await startLive(micId, sinkId);
        lastError = '';
      } catch (err) {
        await teardown();
        lastError = describe(err);
        report();
        retryTimer = setTimeout(() => schedule(apply), 3000);
        return;
      }
    }
    live.graph.update({ active: cfg.active, tone: cfg.tone, fine: cfg.fine, scramble: cfg.scramble });
    report();
  }

  function describe(err) {
    if (!err) return 'Unknown error';
    if (err.name === 'NotAllowedError') return 'Windows blocked microphone access. Allow desktop apps to use the microphone in Windows privacy settings.';
    if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') return 'No microphone found. Plug one in or choose another in Settings.';
    if (err.name === 'NotReadableError') return 'The microphone is busy or unavailable. Try another microphone in Settings.';
    return err.message || String(err);
  }

  function schedule(fn) {
    queue = queue.then(fn).catch((e) => { lastError = describe(e); report(); });
    return queue;
  }

  vox.on('engine:config', (next) => {
    if (!next || typeof next !== 'object') return;
    cfg = Object.assign({}, cfg, next);
    schedule(apply);
  });
  vox.on('engine:recheck', () => {
    schedule(async () => { await scanDevices(); });
    schedule(async () => { await teardown(); });
    schedule(apply);
  });
  navigator.mediaDevices.addEventListener('devicechange', () => {
    schedule(scanDevices);
    schedule(apply);
  });

  schedule(async () => {
    await scanDevices();
    report();
    vox.send('engine:ready');
  });
})();
