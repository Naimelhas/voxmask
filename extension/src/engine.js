/*
 * VoxMask voice engine.
 *
 * Pure Web Audio (no AudioWorklet, no eval, no network), so it runs inside any
 * web page regardless of that page's Content Security Policy, and also inside
 * the extension's own pages (voice lab) and OfflineAudioContext.
 *
 * Signal path when masking:
 *   mic -> high-pass -> pitch shifter -> tone EQ -> band limit -> drive
 *       -> ring modulator -> compressor -> output
 * A dry path runs in parallel so masking can be switched off live without
 * restarting the microphone.
 */
(function (root) {
  'use strict';

  // Each tone changes pitch (semitones), spectral tilt (EQ in dB) and texture.
  // Big pitch moves change the voice the most; the EQ reshapes the timbre so a
  // simple "pitch it back" does not restore the original voice.
  const TONES = [
    { id: 'shadow', name: 'Shadow', hint: 'Deeper and calm', pitch: -4, low: 3, mid: -2, midF: 1400, high: -2 },
    { id: 'mist', name: 'Mist', hint: 'Natural, light disguise', pitch: -2.5, low: 1, mid: -4, midF: 1100, high: 1.5 },
    { id: 'bright', name: 'Bright', hint: 'Lighter and higher', pitch: 4, low: -3, mid: 1, midF: 2200, high: 2 },
    { id: 'velvet', name: 'Velvet', hint: 'Soft and androgynous', pitch: 2.5, low: -2, mid: -3, midF: 1300, high: -3 },
    { id: 'giant', name: 'Giant', hint: 'Very deep and big', pitch: -7, low: 4, mid: -1, midF: 900, high: -4 },
    { id: 'pixie', name: 'Pixie', hint: 'Very high and small', pitch: 7, low: -6, mid: 2, midF: 2600, high: 1 },
    { id: 'robot', name: 'Robot', hint: 'Metallic and synthetic', pitch: -1.5, low: 0, mid: 3, midF: 1800, high: 0, ringFreq: 55, ring: 0.75 },
    { id: 'radio', name: 'Radio', hint: 'Walkie-talkie', pitch: -1.5, low: -2, mid: 5, midF: 1600, high: -2, band: [380, 3000], drive: 0.55 },
  ];
  const TONE_BY_ID = Object.fromEntries(TONES.map((t) => [t.id, t]));
  const DEFAULT_TONE = 'shadow';

  function getTone(id) {
    return TONE_BY_ID[id] || TONE_BY_ID[DEFAULT_TONE];
  }

  function gainNode(ctx, value) {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  }

  function biquad(ctx, type, freq, q, gain) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q !== undefined) f.Q.value = q;
    if (gain !== undefined) f.gain.value = gain;
    return f;
  }

  function ramp(param, value, ctx, tc) {
    const now = ctx.currentTime;
    try {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(value, now, tc === undefined ? 0.02 : tc);
    } catch (e) {
      param.value = value;
    }
  }

  /*
   * Granular delay-line pitch shifter (two overlapping taps, Hann crossfade).
   * A delay that grows linearly lowers the pitch; one that shrinks raises it.
   * Each tap's delay resets while its crossfade is silent, so the jump is
   * inaudible. Works entirely on the audio thread with native nodes.
   */
  function createPitchShifter(ctx) {
    const T = 0.1; // grain period in seconds
    const sr = ctx.sampleRate;
    const N = Math.max(256, Math.round(T * sr));
    const makeBuffer = (fn) => {
      const b = ctx.createBuffer(1, N, sr);
      const d = b.getChannelData(0);
      for (let i = 0; i < N; i++) d[i] = fn(i / N);
      return b;
    };
    const rampUp = makeBuffer((p) => p); // growing delay -> pitch down
    const rampDown = makeBuffer((p) => 1 - p); // shrinking delay -> pitch up
    const fade = makeBuffer((p) => Math.sin(Math.PI * p) ** 2); // sums to 1 at 50% overlap

    const input = gainNode(ctx, 1);
    const output = gainNode(ctx, 1);
    const sources = [];
    const taps = [];

    // Slow, irregular pitch drift ("voiceprint scramble").
    const lfoA = ctx.createOscillator();
    lfoA.frequency.value = 0.23;
    const lfoB = ctx.createOscillator();
    lfoB.frequency.value = 0.071;
    const lfoBGain = gainNode(ctx, 0.6);
    const jitter = gainNode(ctx, 0);
    lfoA.connect(jitter);
    lfoB.connect(lfoBGain);
    lfoBGain.connect(jitter);
    sources.push(lfoA, lfoB);

    const start = ctx.currentTime + 0.03;
    for (let k = 0; k < 2; k++) {
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0;
      const srcUp = ctx.createBufferSource();
      srcUp.buffer = rampUp;
      srcUp.loop = true;
      const srcDown = ctx.createBufferSource();
      srcDown.buffer = rampDown;
      srcDown.loop = true;
      const selUp = gainNode(ctx, 1);
      const selDown = gainNode(ctx, 0);
      const depth = gainNode(ctx, 0);
      srcUp.connect(selUp);
      srcDown.connect(selDown);
      selUp.connect(depth);
      selDown.connect(depth);
      jitter.connect(depth.gain);
      depth.connect(delay.delayTime);

      const fadeSrc = ctx.createBufferSource();
      fadeSrc.buffer = fade;
      fadeSrc.loop = true;
      const mix = gainNode(ctx, 0);
      fadeSrc.connect(mix.gain);

      input.connect(delay);
      delay.connect(mix);
      mix.connect(output);

      const offset = (k * T) / 2;
      for (const s of [srcUp, srcDown, fadeSrc]) s.start(start, offset);
      sources.push(srcUp, srcDown, fadeSrc);
      taps.push({ selUp, selDown, depth, delay, mix });
    }
    lfoA.start(start);
    lfoB.start(start);

    let ratio = 1;
    let jitterOn = false;

    function applyJitter() {
      const amount = Math.abs(ratio - 1) * T;
      // +-2% pitch wander, never larger than the shift itself (keeps delay >= 0).
      const j = jitterOn ? Math.min(0.02 * T, amount * 0.6) / 1.6 : 0;
      ramp(jitter.gain, j, ctx, 0.05);
    }

    return {
      input,
      output,
      setRatio(r) {
        ratio = Math.min(2, Math.max(0.5, r));
        const amount = Math.abs(ratio - 1) * T;
        const down = ratio < 1;
        for (const t of taps) {
          ramp(t.selUp.gain, down ? 1 : 0, ctx, 0.015);
          ramp(t.selDown.gain, down ? 0 : 1, ctx, 0.015);
          ramp(t.depth.gain, amount, ctx, 0.02);
        }
        applyJitter();
      },
      setJitter(on) {
        jitterOn = !!on;
        applyJitter();
      },
      dispose() {
        for (const s of sources) {
          try { s.stop(); } catch (e) { /* already stopped */ }
          try { s.disconnect(); } catch (e) { /* ignore */ }
        }
        for (const t of taps) {
          for (const n of [t.selUp, t.selDown, t.depth, t.delay, t.mix]) {
            try { n.disconnect(); } catch (e) { /* ignore */ }
          }
        }
        try { input.disconnect(); } catch (e) { /* ignore */ }
        try { output.disconnect(); } catch (e) { /* ignore */ }
      },
    };
  }

  function makeDriveCurve() {
    const n = 2048;
    const curve = new Float32Array(n);
    const k = 6;
    const norm = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(k * x) / norm;
    }
    return curve;
  }

  /**
   * Builds the voice graph between `input` and `output` (any AudioNodes).
   * Options: { active, tone, fine, scramble }.
   */
  function createVoiceGraph(ctx, input, output, options) {
    const opts = Object.assign({ active: true, tone: DEFAULT_TONE, fine: 0, scramble: true }, options || {});
    const all = [];
    const track = (n) => { all.push(n); return n; };

    const inGain = track(gainNode(ctx, 1));
    const dry = track(gainNode(ctx, opts.active ? 0 : 1));
    const wet = track(gainNode(ctx, opts.active ? 1 : 0));
    const out = track(gainNode(ctx, 1));

    const hp = track(biquad(ctx, 'highpass', 75, 0.7));
    const shifter = createPitchShifter(ctx);
    const low = track(biquad(ctx, 'lowshelf', 260, undefined, 0));
    const mid = track(biquad(ctx, 'peaking', 1400, 1.0, 0));
    const high = track(biquad(ctx, 'highshelf', 3800, undefined, 0));
    const bandHp = track(biquad(ctx, 'highpass', 20, 0.7));
    const bandLp = track(biquad(ctx, 'lowpass', 20000, 0.7));

    // Drive: parallel clean / saturated paths (curve is set only once).
    const driveIn = track(gainNode(ctx, 1));
    const clean = track(gainNode(ctx, 1));
    const shaper = track(ctx.createWaveShaper());
    shaper.curve = makeDriveCurve();
    shaper.oversample = '2x';
    const preShaper = track(gainNode(ctx, 2.5));
    const driven = track(gainNode(ctx, 0));

    // Ring modulator: out = (1 - a) * x + a * x * sin(2*pi*f*t)
    const ringIn = track(gainNode(ctx, 1));
    const ringDry = track(gainNode(ctx, 1));
    const ringMod = track(gainNode(ctx, 0));
    const osc = track(ctx.createOscillator());
    osc.frequency.value = 55;
    const oscDepth = track(gainNode(ctx, 0));

    const comp = track(ctx.createDynamicsCompressor());
    comp.threshold.value = -26;
    comp.knee.value = 12;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    const makeup = track(gainNode(ctx, 1.35));

    input.connect(inGain);
    inGain.connect(dry);
    dry.connect(out);

    inGain.connect(hp);
    hp.connect(shifter.input);
    shifter.output.connect(low);
    low.connect(mid);
    mid.connect(high);
    high.connect(bandHp);
    bandHp.connect(bandLp);
    bandLp.connect(driveIn);
    driveIn.connect(clean);
    driveIn.connect(preShaper);
    preShaper.connect(shaper);
    shaper.connect(driven);
    clean.connect(ringIn);
    driven.connect(ringIn);
    ringIn.connect(ringDry);
    ringIn.connect(ringMod);
    osc.connect(oscDepth);
    oscDepth.connect(ringMod.gain);
    ringDry.connect(comp);
    ringMod.connect(comp);
    comp.connect(makeup);
    makeup.connect(wet);
    wet.connect(out);
    out.connect(output);
    osc.start();

    let disposed = false;
    const state = { active: !!opts.active, tone: getTone(opts.tone).id, fine: Number(opts.fine) || 0, scramble: !!opts.scramble };

    function applyTone() {
      const t = getTone(state.tone);
      const fine = Math.max(-6, Math.min(6, state.fine));
      shifter.setRatio(Math.pow(2, (t.pitch + fine) / 12));
      ramp(low.gain, t.low || 0, ctx);
      ramp(mid.gain, t.mid || 0, ctx);
      ramp(mid.frequency, t.midF || 1400, ctx);
      ramp(high.gain, t.high || 0, ctx);
      const band = t.band || [20, 20000];
      ramp(bandHp.frequency, band[0], ctx);
      ramp(bandLp.frequency, band[1], ctx);
      const d = t.drive || 0;
      ramp(clean.gain, 1 - d, ctx);
      ramp(driven.gain, d * 0.5, ctx);
      const a = t.ring || 0;
      ramp(osc.frequency, t.ringFreq || 55, ctx);
      ramp(ringDry.gain, 1 - a, ctx);
      ramp(oscDepth.gain, a, ctx);
    }

    function applyActive() {
      ramp(dry.gain, state.active ? 0 : 1, ctx, 0.03);
      ramp(wet.gain, state.active ? 1 : 0, ctx, 0.03);
    }

    shifter.setJitter(state.scramble);
    applyTone();
    // Set initial values without ramps so the first samples are already masked.
    dry.gain.value = state.active ? 0 : 1;
    wet.gain.value = state.active ? 1 : 0;

    return {
      update(next) {
        if (disposed || !next) return;
        if ('tone' in next) state.tone = getTone(next.tone).id;
        if ('fine' in next) state.fine = Number(next.fine) || 0;
        if ('scramble' in next) {
          state.scramble = !!next.scramble;
          shifter.setJitter(state.scramble);
        }
        if ('active' in next) {
          state.active = !!next.active;
          applyActive();
        }
        applyTone();
      },
      get state() {
        return Object.assign({}, state);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        try { osc.stop(); } catch (e) { /* ignore */ }
        try { input.disconnect(inGain); } catch (e) { /* ignore */ }
        shifter.dispose();
        for (const n of all) {
          try { n.disconnect(); } catch (e) { /* ignore */ }
        }
      },
    };
  }

  root.__voxmaskEngine = { TONES, DEFAULT_TONE, getTone, createVoiceGraph };
})(typeof globalThis !== 'undefined' ? globalThis : window);
