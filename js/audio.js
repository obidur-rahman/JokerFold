/* Jokerfold — tiny WebAudio synth. No assets; everything is generated. */
'use strict';

const Sound = (() => {
  let ctx = null;
  let master = null;
  let muted = false;
  try { muted = localStorage.getItem('jokerfold.mute') === '1'; } catch (e) {}

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(opts) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + (opts.delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = opts.type || 'triangle';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.slide), t0 + (opts.dur || 0.1));
    const vol = opts.gain != null ? opts.gain : 0.5;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.1));
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + (opts.dur || 0.1) + 0.05);
  }

  function noise(opts) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + (opts.delay || 0);
    const dur = opts.dur || 0.08;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = opts.freq || 900;
    const g = c.createGain();
    g.gain.value = opts.gain != null ? opts.gain : 0.25;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  const api = {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem('jokerfold.mute', muted ? '1' : '0'); } catch (e) {}
      if (!muted) api.click();
      return muted;
    },
    click()  { tone({ freq: 1150, dur: 0.045, type: 'sine', gain: 0.25 }); },
    slide()  { noise({ freq: 700, dur: 0.07, gain: 0.14 }); },
    spawn()  { tone({ freq: 520, dur: 0.05, type: 'sine', gain: 0.12 }); },
    merge(comboIdx, value) {
      const step = Math.min(comboIdx, 7);
      const f = 240 * Math.pow(1.13, step) * Math.pow(1.02, Math.log2(value || 2));
      tone({ freq: f, dur: 0.11, type: 'triangle', gain: 0.5 });
      tone({ freq: f * 1.5, dur: 0.09, type: 'sine', gain: 0.22, delay: 0.015 });
      if (value >= 64) { tone({ freq: 85, dur: 0.14, type: 'sine', gain: 0.55 }); noise({ freq: 400, dur: 0.06, gain: 0.12 }); }
    },
    combo(n) {
      for (let i = 0; i < Math.min(n, 5); i++)
        tone({ freq: 660 * Math.pow(1.2, i), dur: 0.07, type: 'square', gain: 0.14, delay: i * 0.05 });
    },
    buy()    { tone({ freq: 880, dur: 0.07, type: 'square', gain: 0.22 }); tone({ freq: 1320, dur: 0.1, type: 'square', gain: 0.22, delay: 0.07 }); },
    sell()   { tone({ freq: 660, dur: 0.07, type: 'square', gain: 0.2 }); tone({ freq: 440, dur: 0.1, type: 'square', gain: 0.2, delay: 0.07 }); },
    error()  { tone({ freq: 130, dur: 0.14, type: 'sawtooth', gain: 0.22 }); },
    item()   { tone({ freq: 740, dur: 0.06, type: 'triangle', gain: 0.3 }); tone({ freq: 988, dur: 0.09, type: 'triangle', gain: 0.3, delay: 0.06 }); },
    smash()  { noise({ freq: 500, dur: 0.16, gain: 0.4 }); tone({ freq: 70, dur: 0.16, type: 'sine', gain: 0.5 }); },
    clear()  { [392, 523, 659].forEach((f, i) => tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.35, delay: i * 0.09 })); },
    victory() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.35, delay: i * 0.11 })); },
    gameover() { [220, 174, 146, 110].forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'sawtooth', gain: 0.16, delay: i * 0.16 })); },
  };
  return api;
})();