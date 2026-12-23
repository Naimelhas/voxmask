/*
 * Runs in the page's own JavaScript world at document_start.
 * Wraps getUserMedia so that, on sites where VoxMask is active, the page
 * receives a microphone track that has already been through the voice engine.
 * On every other site the original microphone is returned untouched.
 */
(function () {
  'use strict';

  const engine = globalThis.__voxmaskEngine;
  try { delete globalThis.__voxmaskEngine; } catch (e) { globalThis.__voxmaskEngine = undefined; }
  if (!engine || globalThis.__voxmaskHooked) return;
  try {
    Object.defineProperty(globalThis, '__voxmaskHooked', { value: true, enumerable: false });
  } catch (e) { /* ignore */ }

  const MD = globalThis.MediaDevices;
  if (!MD || !MD.prototype || typeof MD.prototype.getUserMedia !== 'function') return;

  const EVT_SETTINGS = 'voxmask:settings';
  const EVT_HELLO = 'voxmask:hello';
  const EVT_STATUS = 'voxmask:status';

  let settings = null; // { active, tone, fine, scramble, toast, blockSpeechApi, toneName }
  let readyResolve;
  const ready = new Promise((r) => { readyResolve = r; });
  const graphs = new Set(); // live { graph, ... }
  let audioCtx = null;
  let speechApiUsed = false;
  let restartHint = false;

  window.addEventListener(EVT_SETTINGS, (ev) => {
    let next;
    try { next = JSON.parse(ev.detail); } catch (e) { return; }
    if (!next || typeof next !== 'object') return;
    const prev = settings;
    settings = next;
    readyResolve();
    for (const g of graphs) {
      g.graph.update({ active: next.active, tone: next.tone, fine: next.fine, scramble: next.scramble });
    }
    if (prev && prev.active !== next.active && next.active && graphs.size === 0 && hadUnmaskedMic) {
      restartHint = true;
      toast('VoxMask is on. Turn the mic off and on again to mask it.');
    } else if (prev && graphs.size > 0 && (prev.tone !== next.tone || prev.active !== next.active)) {
      toast(next.active ? 'Voice masked · ' + engine.getTone(next.tone).name : 'VoxMask paused on this site');
    }
    report();
  });

  function report() {
    const detail = JSON.stringify({
      live: graphs.size,
      masking: graphs.size > 0 && !!(settings && settings.active),
      speechApiUsed,
      restartHint,
    });
    window.dispatchEvent(new CustomEvent(EVT_STATUS, { detail }));
  }

  window.dispatchEvent(new CustomEvent(EVT_HELLO));

  function waitForSettings(ms) {
    if (settings) return Promise.resolve(settings);
    return Promise.race([ready.then(() => settings), new Promise((r) => setTimeout(() => r(settings), ms))]);
  }

  function getContext() {
    if (audioCtx && audioCtx.state !== 'closed') return audioCtx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    audioCtx = new AC({ latencyHint: 'interactive' });
    const resume = () => {
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    };
    for (const t of ['pointerdown', 'keydown', 'touchstart']) {
      window.addEventListener(t, resume, { capture: true, passive: true });
    }
    return audioCtx;
  }

  function wantsAudio(constraints) {
    return !!(constraints && constraints.audio);
  }

  let hadUnmaskedMic = false;

  function wrapStream(stream) {
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length) return stream;
    const micTrack = audioTracks[0];
    const ctx = getContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const source = ctx.createMediaStreamSource(new MediaStream([micTrack]));
    const dest = ctx.createMediaStreamDestination();
    dest.channelCount = 1;
    dest.channelCountMode = 'explicit';
    const graph = engine.createVoiceGraph(ctx, source, dest, {
      active: settings.active,
      tone: settings.tone,
      fine: settings.fine,
      scramble: settings.scramble,
    });
    const entry = { graph, micTrack, source, dest, liveTracks: new Set() };
    graphs.add(entry);

    const cleanup = () => {
      if (!graphs.has(entry)) return;
      graphs.delete(entry);
      graph.dispose();
      try { source.disconnect(); } catch (e) { /* ignore */ }
      try { micTrack.stop(); } catch (e) { /* ignore */ }
      for (const t of audioTracks.slice(1)) { try { t.stop(); } catch (e) { /* ignore */ } }
      report();
    };

    const outTrack = dest.stream.getAudioTracks()[0];
    patchTrack(outTrack, entry, cleanup);

    micTrack.addEventListener('ended', () => {
      for (const t of entry.liveTracks) {
        try { t.dispatchEvent(new Event('ended')); } catch (e) { /* ignore */ }
      }
      cleanup();
    });

    const out = new MediaStream([outTrack, ...stream.getVideoTracks()]);
    report();
    if (settings.toast && settings.active) toast('Voice masked · ' + engine.getTone(settings.tone).name);
    return out;
  }

  // Make the processed track behave like the real microphone track.
  function patchTrack(track, entry, cleanup) {
    const mic = entry.micTrack;
    entry.liveTracks.add(track);
    const nativeStop = track.stop.bind(track);
    const nativeClone = track.clone.bind(track);
    const def = (name, value) => {
      try { Object.defineProperty(track, name, { value, configurable: true, writable: true }); } catch (e) { /* ignore */ }
    };
    try {
      Object.defineProperty(track, 'label', { get: () => mic.label, configurable: true });
    } catch (e) { /* ignore */ }
    def('getSettings', () => {
      const own = MediaStreamTrack.prototype.getSettings.call(track);
      return Object.assign({}, own, mic.getSettings(), { channelCount: 1 });
    });
    def('getCapabilities', () => (mic.getCapabilities ? mic.getCapabilities() : {}));
    def('getConstraints', () => mic.getConstraints());
    def('applyConstraints', (c) => mic.applyConstraints(c));
    let stopped = false;
    def('stop', () => {
      if (stopped) return;
      stopped = true;
      nativeStop();
      entry.liveTracks.delete(track);
      if (entry.liveTracks.size === 0) cleanup();
    });
    def('clone', () => {
      const c = nativeClone();
      patchTrack(c, entry, cleanup);
      return c;
    });
  }

  const nativeGUM = MD.prototype.getUserMedia;
  const hooked = {
    getUserMedia(constraints) {
      const self = this;
      const p = nativeGUM.call(self, constraints);
      if (!wantsAudio(constraints)) return p;
      return p.then(async (stream) => {
        const s = await waitForSettings(2000);
        if (!s || !s.active) {
          hadUnmaskedMic = true;
          return stream;
        }
        try {
          restartHint = false;
          return wrapStream(stream);
        } catch (err) {
          console.warn('[VoxMask] could not process the microphone, using it unchanged:', err);
          return stream;
        }
      });
    },
  };
  try {
    Object.defineProperty(MD.prototype, 'getUserMedia', {
      value: hooked.getUserMedia,
      configurable: true,
      writable: true,
      enumerable: true,
    });
  } catch (e) {
    return;
  }

  // Legacy callback API.
  const legacyNames = ['getUserMedia', 'webkitGetUserMedia', 'mozGetUserMedia'];
  for (const name of legacyNames) {
    if (typeof navigator[name] === 'function') {
      try {
        navigator[name] = function (constraints, ok, fail) {
          navigator.mediaDevices.getUserMedia(constraints).then(ok, fail);
        };
      } catch (e) { /* ignore */ }
    }
  }

  // Browser speech recognition sends raw audio straight from the browser and
  // cannot be masked. Warn (or block, if the user chose that) on active sites.
  for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) {
    const Native = globalThis[name];
    if (typeof Native !== 'function') continue;
    const nativeStart = Native.prototype.start;
    Native.prototype.start = function (...args) {
      if (settings && settings.active) {
        speechApiUsed = true;
        report();
        if (settings.blockSpeechApi) {
          toast('VoxMask blocked unmaskable voice input on this site.');
          const self = this;
          setTimeout(() => {
            try {
              const e = new Event('error');
              e.error = 'not-allowed';
              e.message = 'Blocked by VoxMask';
              self.dispatchEvent(e);
              self.dispatchEvent(new Event('end'));
            } catch (err) { /* ignore */ }
          }, 0);
          return undefined;
        }
        toast('Heads up: this voice input uses the browser\'s speech service, which VoxMask cannot mask.', 6000);
      }
      return nativeStart.apply(this, args);
    };
  }

  // Small, unobtrusive on-page notice (top frame only).
  let toastHost = null;
  let toastTimer = null;
  function toast(text, ms) {
    if (window.top !== window) return;
    if (settings && settings.toast === false && !/cannot|blocked|again/.test(text)) return;
    const show = () => {
      if (!document.documentElement) return;
      if (!toastHost) {
        toastHost = document.createElement('voxmask-toast');
        const shadow = toastHost.attachShadow({ mode: 'closed' });
        shadow.innerHTML =
          '<style>' +
          ':host{all:initial}' +
          '.t{position:fixed;z-index:2147483647;left:50%;bottom:28px;transform:translate(-50%,12px);opacity:0;' +
          'display:flex;align-items:center;gap:10px;max-width:min(520px,calc(100vw - 32px));padding:10px 16px 10px 12px;' +
          'border-radius:10px 2px 10px 2px;corner-shape:bevel;background:rgba(14,14,20,.95);color:#edecf4;' +
          'border:1px solid rgba(163,149,255,.45);backdrop-filter:blur(12px);' +
          'font:600 12px/1.35 "Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif;letter-spacing:.04em;' +
          'box-shadow:0 12px 32px rgba(0,0,0,.45),0 0 22px -6px rgba(138,120,255,.7);' +
          'transition:opacity .2s ease,transform .2s ease;pointer-events:none}' +
          '.t.on{opacity:1;transform:translate(-50%,0)}' +
          '.d{width:28px;height:14px;flex:none;display:block}' +
          '</style><div class="t"><svg class="d" viewBox="0 0 164 80" aria-hidden="true"><g transform="translate(2 -16)" fill="none" stroke-linecap="round" stroke-width="10"><path stroke="#A395FF" d="M8 27 C39 27 44 85 80 85 C116 85 121 27 152 27"/><path stroke="#43E5CF" d="M8 85 C39 85 44 27 80 27 C116 27 121 85 152 85"/><path stroke="#A395FF" d="M80 85 C116 85 121 27 152 27"/><path stroke="#43E5CF" stroke-width="8" d="M10 48v16 M24 54v4 M66 52v8 M80 43v26 M94 52v8 M136 54v4 M150 48v16"/></g></svg><span class="m"></span></div>';
        toastHost._box = shadow.querySelector('.t');
        toastHost._msg = shadow.querySelector('.m');
      }
      if (!toastHost.isConnected) document.documentElement.appendChild(toastHost);
      toastHost._msg.textContent = text;
      requestAnimationFrame(() => toastHost._box.classList.add('on'));
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastHost._box.classList.remove('on'), ms || 2600);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show, { once: true });
    else show();
  }
})();
