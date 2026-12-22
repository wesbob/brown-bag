'use strict';
// Sound engine. Works on a live AudioContext or an OfflineAudioContext (for WAV export).
const VOICES = ['Hum', 'Kazoo', 'Music box', 'Bottle'];
const HONK = 4;
const ENV = [ // attack, decay, sustain, release, level
  [.05, .3, .8, .22, .34], [.012, .2, .7, .1, .17], [.002, .9, 0, .5, .34], [.06, .3, .75, .25, .4], [.01, .15, .8, .08, .3],
];

// One-shot sounds, drawn sample by sample.
function makeHits(sr) {
  const out = {}, T = Math.PI * 2;
  const make = (name, dur, fn) => {
    const a = new Float32Array(dur * sr | 0);
    for (let i = 0; i < a.length; i++) a[i] = fn(i / sr) * Math.min(1, (a.length - i) / (sr * .01));
    out[name] = a;
  };
  const rnd = () => Math.random() * 2 - 1;
  let lp = 0, lp2 = 0, ph = 0;
  const step = f => (ph += T * f / sr);
  make('kick', .5, t => Math.sin(step(48 + 130 * Math.exp(-t * 34))) * Math.exp(-t * 8) * .95 + rnd() * Math.exp(-t * 300) * .25);
  ph = 0;
  make('snare', .28, t => { const n = rnd(); lp += (n - lp) * .35; return (n - lp) * Math.exp(-t * 17) * .5 + Math.sin(step(170 + 60 * Math.exp(-t * 40))) * Math.exp(-t * 26) * .5; });
  make('hat', .07, t => { const n = rnd(); lp += (n - lp) * .5; return (n - lp) * Math.exp(-t * 75) * .5; });
  make('shaker', .16, t => { const n = rnd(); lp += (n - lp) * .55; return (n - lp) * Math.min(1, t / .045) * Math.exp(-t * 24) * .55; });
  make('clap', .25, t => { const n = rnd(); lp += (n - lp) * .4; lp2 += (lp - lp2) * .08; const e = t < .03 ? Math.exp(-(t % .01) * 200) : Math.exp(-(t - .03) * 22); return (lp - lp2) * e * .9; });
  ph = 0;
  make('block', .12, t => (Math.sin(T * 820 * t) + .5 * Math.sin(T * 1310 * t)) * Math.exp(-t * 55) * .45);
  make('bell', 1.1, t => (Math.sin(T * 2093 * t) + .6 * Math.sin(T * 3520 * t) + .4 * Math.sin(T * 5587 * t)) * Math.exp(-t * 5) * .16);
  let g = 0;
  make('crinkle', .34, t => { if (Math.random() < .006) g = Math.random(); g *= .994; const n = rnd(); lp += (n - lp) * .3; return (n - lp) * g * Math.exp(-t * 6) * 1.1; });
  ph = 0;
  make('plink', .3, t => Math.sin(step(500 + 1500 * Math.min(1, t * 9) ** 2)) * Math.exp(-t * 16) * .45);
  ph = 0;
  make('boing', .75, t => { const s = step(130 + 60 * Math.exp(-t * 3) + 70 * Math.sin(T * 17 * t) * Math.exp(-t * 3.5)); return (Math.sin(s) + .4 * Math.sin(s * 3)) * Math.exp(-t * 5) * .45; });
  make('tick', .03, t => (Math.sin(T * 1900 * t) + rnd() * .5) * Math.exp(-t * 220) * .28);
  make('clack', .09, t => (Math.sin(T * 430 * t) + rnd() * .4) * Math.exp(-t * 70) * .55);
  make('met', .05, t => Math.sin(T * 1250 * t) * Math.exp(-t * 90) * .35);
  make('metUp', .05, t => Math.sin(T * 1870 * t) * Math.exp(-t * 90) * .45);
  return out;
}

class Engine {
  constructor(ctx) {
    this.ctx = ctx;
    this.live = new Set();
    this.hits = {};
    const raw = makeHits(ctx.sampleRate);
    for (const k in raw) this.hits[k] = [this.buf(raw[k]), this.buf(raw[k].slice().reverse())];

    const G = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16;
    this.master = G(.6); this.master.connect(comp);
    const lid = ctx.createWaveShaper(), trim = G(.9), cv = new Float32Array(4097); // rounds off peaks so nothing ever clips
    for (let i = 0; i < 4097; i++) { const x = i / 2048 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .6 ? a : .6 + .35 * Math.tanh((a - .6) / .35)); }
    lid.curve = cv; comp.connect(trim); trim.connect(lid); lid.connect(ctx.destination);

    // Cloud: a long soft reverb, shared by the live face at a low level
    this.cloudIn = G(1);
    const conv = ctx.createConvolver(), n = ctx.sampleRate * 3.6 | 0, ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let l = 0;
      for (let i = 0; i < n; i++) { const u = i / n; l += (Math.random() * 2 - 1 - l) * (.5 - .42 * u); d[i] = l * (1 - u) ** 2.6 * Math.min(1, i / 900); }
    }
    conv.buffer = ir; this.cloudIn.connect(conv); conv.connect(this.master);

    this.face = G(1); this.face.connect(this.master);
    const faceSend = G(.16); this.face.connect(faceSend); faceSend.connect(this.cloudIn);

    // Playback effects, in series: crumple, fog, warp, stutter, then echo and cloud sends
    this.fxIn = G(1); this.dry = G(1); this.dry.connect(this.master);
    this.shape = ctx.createWaveShaper(); this.crClean = G(1); this.crWet = G(0); const afterCr = G(1);
    this.crDrive = G(1);
    this.fxIn.connect(this.crClean); this.crClean.connect(afterCr);
    this.fxIn.connect(this.crDrive); this.crDrive.connect(this.shape); this.shape.connect(this.crWet); this.crWet.connect(afterCr);
    this.fog = ctx.createBiquadFilter(); this.fog.type = 'lowpass'; this.fog.Q.value = .8; this.fog.frequency.value = 20000;
    afterCr.connect(this.fog);
    this.warp = ctx.createDelay(.1); this.warp.delayTime.value = .02;
    this.wow = [[.55, .008], [5.3, .0009]].map(([f, d]) => {
      const o = ctx.createOscillator(), g = G(0); o.frequency.value = f; o.connect(g); g.connect(this.warp.delayTime); o.start();
      return { g, d };
    });
    this.fog.connect(this.warp);
    this.thru = G(1); const post = G(1); this.warp.connect(this.thru); this.thru.connect(post);
    this.freeze = [0, 1, 2].map(() => {
      const w = G(1), d = ctx.createDelay(2), fb = G(0), o = G(0);
      this.warp.connect(w); w.connect(d); d.connect(fb); fb.connect(d); d.connect(o); o.connect(post);
      return { w, d, fb, o };
    });
    post.connect(this.master);
    this.echoSend = G(0); this.echo = ctx.createDelay(2); const fb = G(.5), el = ctx.createBiquadFilter();
    el.type = 'lowpass'; el.frequency.value = 2400;
    post.connect(this.echoSend); this.echoSend.connect(this.echo); this.echo.connect(el); el.connect(fb); fb.connect(this.echo); el.connect(this.master);
    this.cloudSend = G(0); post.connect(this.cloudSend); el.connect(this.cloudSend); this.cloudSend.connect(this.cloudIn);

    this.tracks = Array.from({ length: 8 }, () => {
      const g = G(1), wet = G(1), dry = G(0);
      g.connect(wet); g.connect(dry); wet.connect(this.fxIn); dry.connect(this.dry);
      return { g, wet, dry };
    });
  }
  buf(a) { const b = this.ctx.createBuffer(1, a.length, this.ctx.sampleRate); b.getChannelData(0).set(a); return b; }
  to(param, v, tc = .03) { param.setTargetAtTime(v, this.ctx.currentTime, tc); }

  setTrack(i, t) {
    const n = this.tracks[i];
    this.to(n.g.gain, t.mute ? 0 : t.vol, .012); this.to(n.wet.gain, t.fx ? 1 : 0); this.to(n.dry.gain, t.fx ? 0 : 1);
  }
  setFx(fx, bpm) {
    const c = fx.crumple;
    const key = Math.round(c * 50);
    if (key !== this.crKey) {
      this.crKey = key;
      const steps = 2 ** (6 - 4.2 * c), cv = new Float32Array(2048);
      for (let i = 0; i < 2048; i++) { const x = i / 1023.5 - 1; cv[i] = Math.round(Math.tanh(x * 1.6) * steps) / steps; }
      this.shape.curve = cv;
    }
    this.to(this.crDrive.gain, 1 + c * 2.5); this.to(this.crWet.gain, Math.min(1, c * 4) * (1 - c * .45)); this.to(this.crClean.gain, 1 - Math.min(1, c * 4));
    this.to(this.fog.frequency, Math.min(this.ctx.sampleRate * .45, 20000 * (180 / 20000) ** fx.fog));
    this.wow.forEach(w => this.to(w.g.gain, w.d * fx.warp, .1));
    this.to(this.echoSend.gain, fx.echo * .85); this.to(this.cloudSend.gain, fx.cloud * 1.5);
    this.to(this.echo.delayTime, 45 / bpm, .08);
    if (bpm !== this.bpm) {
      this.bpm = bpm;
      this.freeze.forEach((f, i) => { f.d.delayTime.value = Math.round(60 / bpm / 2 ** i * this.ctx.sampleRate) / this.ctx.sampleRate; });
    }
  }
  stutter(k) { // -1 lets go
    this.to(this.thru.gain, k < 0 ? 1 : 0, .003);
    this.freeze.forEach((f, i) => { const on = i === k; this.to(f.w.gain, on ? 0 : 1, .002); this.to(f.fb.gain, on ? 1 : 0, .002); this.to(f.o.gain, on ? 1 : 0, .003); });
  }

  hit(dest, t, name, rate = 1, rev = false) {
    const s = this.ctx.createBufferSource(); s.buffer = this.hits[name][rev ? 1 : 0]; s.playbackRate.value = rate;
    s.connect(dest); s.start(t);
    const h = { kill: () => { try { s.stop(); } catch {} } };
    this.live.add(h); s.onended = () => { this.live.delete(h); s.disconnect(); };
  }

  // e: {f:[hz], v, tone, wob, long, p:[[beats, cents]]}. len in seconds, or null while a key is held.
  voice(dest, t, e, len = null, rate = 1, rev = false, spb = .5) {
    const c = this.ctx, [a, d, s, r0, lvl] = ENV[e.v], r = e.long ? Math.max(1.4, r0) : r0, oscs = [];
    const amp = c.createGain(), lp = c.createBiquadFilter(), bend = c.createConstantSource();
    amp.gain.value = 0; bend.offset.value = 0;
    lp.type = 'lowpass'; lp.Q.value = 1.5 + e.tone * 3; lp.frequency.value = 260 * 34 ** e.tone;
    lp.connect(amp); amp.connect(dest);
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = 3.2 + e.wob * 3.4; depth.gain.value = e.wob ** 1.5 * 90; lfo.connect(depth);
    const osc = (type, f, det, out, g = 1) => {
      const o = c.createOscillator(), k = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; k.gain.value = g;
      bend.connect(o.detune); depth.connect(o.detune); o.connect(k); k.connect(out); oscs.push(o); return o;
    };
    let src = lp;
    if (e.v === 0 || e.v === HONK) { // a mouth: parallel formants
      src = c.createGain();
      const T = e.tone, F = e.v ? [[620, 5, 1.6], [1350, 6, 1], [2600, 7, .4]] : [[330 + 420 * T, 4, 1.5], [780 + 440 * T, 6, .9], [2500, 8, .35]];
      for (const [f, q, g] of F) { const b = c.createBiquadFilter(), k = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; k.gain.value = g * 1.6; src.connect(b); b.connect(k); k.connect(e.v ? amp : lp); }
      const body = c.createGain(); body.gain.value = .22; src.connect(body); body.connect(lp);
    }
    const n = 1 / Math.sqrt(e.f.length);
    for (let f of e.f) {
      f *= rate;
      if (e.v === 0) { osc('sawtooth', f, -7, src, .5 * n); osc('sawtooth', f, 8, src, .5 * n); osc('sine', f / 2, 0, src, .3 * n); }
      else if (e.v === 1) { osc('sawtooth', f, 0, src, .7 * n); osc('square', f, 5, src, .45 * n); }
      else if (e.v === 2) { // bell: one sine pushing another
        const car = osc('sine', f * 2, 0, src, n), mod = c.createOscillator(), mg = c.createGain();
        mod.frequency.value = f * 7; mg.gain.setValueAtTime(f * (.6 + 3 * e.tone), t); mg.gain.setTargetAtTime(0, t, .12);
        mod.connect(mg); mg.connect(car.frequency); oscs.push(mod); osc('sine', f, 0, src, .35 * n);
      }
      else if (e.v === 3) { osc('triangle', f, 0, src, .8 * n); osc('sine', f * 2, 3, src, .22 * n); }
      else { osc('sawtooth', f, 0, src, .6); osc('square', f * 1.006, 0, src, .4); }
    }
    if (e.v === 3) {
      const b = c.createBufferSource(), q = c.createBiquadFilter(), k = c.createGain(); b.buffer = this.noise ||= this.buf(Float32Array.from({ length: c.sampleRate }, () => Math.random() * 2 - 1));
      b.loop = true; q.type = 'bandpass'; q.frequency.value = e.f[0] * 2 * rate; q.Q.value = 9; k.gain.value = .5; b.connect(q); q.connect(k); k.connect(src); oscs.push(b);
    }
    const all = [...oscs, lfo, bend]; all.forEach(o => o.start(t));
    const g = amp.gain, h = {};
    const end = (at, tc) => { g.cancelScheduledValues(at); g.setTargetAtTime(0, at, tc); all.forEach(o => { try { o.stop(at + tc * 8); } catch {} }); };
    if (rev && len !== null) { // played backwards: swells up, then stops dead
      const L = Math.max(len, .12); g.setValueAtTime(.0008, t); g.exponentialRampToValueAtTime(lvl, t + L); g.setTargetAtTime(0, t + L + .002, .006); all.forEach(o => o.stop(t + L + .06));
    } else {
      g.setTargetAtTime(lvl, t, a / 2.5); g.setTargetAtTime(lvl * s, t + a * 2, e.long && e.v === 2 ? 1.2 : d);
      if (len !== null) end(t + Math.max(len, .05), r / 4);
    }
    for (const [b, cents] of e.p || []) bend.offset.setTargetAtTime(cents, t + (rev ? Math.max(0, len - b * spb) : b * spb), .02);
    h.release = () => end(c.currentTime, r / 4);
    h.kill = () => end(c.currentTime, .012);
    h.bend = cents => bend.offset.setTargetAtTime(cents, c.currentTime, .02);
    this.live.add(h);
    all[0].onended = () => { this.live.delete(h); amp.disconnect(); };
    return h;
  }
  silence() { for (const h of [...this.live]) h.kill(); }
}

function wavBlob(ab) {
  const n = ab.length, v = new DataView(new ArrayBuffer(44 + n * 4)), L = ab.getChannelData(0), R = ab.getChannelData(1);
  const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, ab.sampleRate, true); v.setUint32(28, ab.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, (c ? R : L)[i])) * 32767, true);
  return new Blob([v], { type: 'audio/wav' });
}
