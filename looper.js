'use strict';
// Loop state, transport and recording. Loops are stored as notes, not audio, so tempo, speed and direction stay editable.
const LEN = 16, KEY = 'brownbag.v1'; // 16 beats = 4 bars
const blank = () => ({ ev: [], mute: false, fx: true, vol: 1 });
const S = {
  bpm: 84, click: true, snap: false, sel: 0, rate: 1, rev: 0,
  tone: .55, wob: .2, voice: 0, oct: 0, long: 0,
  fx: { echo: .15, cloud: .25, warp: 0, fog: 0, crumple: 0 },
  tracks: Array.from({ length: 8 }, blank),
};
try {
  const o = JSON.parse(localStorage.getItem(KEY));
  if (o && Array.isArray(o.tracks) && o.tracks.length === 8) { o.fx = { ...S.fx, ...o.fx }; Object.assign(S, o); }
} catch {}
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }, 300); };

let eng = null;
const L = { on: false, T0: 0, sched: 0, rec: null, undo: [], vis: [], changed() {}, state() {} };
const bps = () => S.bpm / 60 * S.rate;

function wake() { // must be called from a tap or key press
  if (!eng) {
    const AC = window.AudioContext || window.webkitAudioContext;
    eng = new Engine(new AC({ latencyHint: 'interactive' }));
    eng.setFx(S.fx, S.bpm); S.tracks.forEach((t, i) => eng.setTrack(i, t));
  }
  if (eng.ctx.state !== 'running') eng.ctx.resume();
  return eng;
}
const beatAt = t => (t - L.T0) * bps();
const lag = () => eng.ctx.outputLatency || eng.ctx.baseLatency || 0;
const heard = () => beatAt(eng.ctx.currentTime - lag()); // the beat the player hears right now
function rebase(change) { // keep our place in the loop when tempo or speed changes
  if (!L.on) return change();
  const b = beatAt(eng.ctx.currentTime); change(); L.T0 = eng.ctx.currentTime - b / bps();
}

const spot = e => {
  let t = S.snap ? Math.round(e.t * 4) / 4 : e.t;
  if (S.rev) t = LEN - t - (e.d || 0);
  return ((t % LEN) + LEN) % LEN;
};
function emit(E, from, to, timeOf, seen) {
  const now = E.ctx.currentTime;
  for (let n = Math.max(0, Math.floor(from / LEN)); n <= Math.floor(to / LEN); n++) S.tracks.forEach((tr, i) => {
    if (tr.mute) return;
    for (const e of tr.ev) {
      if (e.skip === n) continue;
      const b = n * LEN + spot(e); if (b < from || b >= to) continue;
      const t = Math.max(now, timeOf(b)), len = (e.d || .15) / bps(), out = E.tracks[i].g;
      if (e.n) E.hit(out, t, e.n, S.rate, !!S.rev); else E.voice(out, t, e, len, S.rate, !!S.rev, 1 / bps());
      seen && seen(t, e.s, len);
    }
  });
}
function tick() {
  if (!L.on) return;
  const t = eng.ctx.currentTime, to = beatAt(t + (document.hidden ? 1.3 : .12)), timeOf = b => L.T0 + b / bps();
  if (to > L.sched) {
    emit(eng, L.sched, to, timeOf, (time, s, len) => L.vis.push({ t: time + lag(), s, end: time + lag() + Math.max(.09, len) }));
    if (S.click || L.sched < 0) for (let b = Math.ceil(L.sched); b < to; b++) if (S.click || b < 0) eng.hit(eng.face, Math.max(t, timeOf(b)), b % 4 ? 'met' : 'metUp');
    L.sched = to;
  }
  const r = L.rec;
  if (r) {
    const b = heard();
    if (r.state === 'wait' && b >= r.cycle * LEN) { r.state = 'on'; L.state(); }
    if (b >= (r.cycle + 1) * LEN) endRec(true);
  }
}
setInterval(tick, 25);

function play(lead = 0) {
  wake(); L.on = true; L.T0 = eng.ctx.currentTime + .08 + lead / bps(); L.sched = -lead;
  S.tracks.forEach(t => t.ev.forEach(e => delete e.skip));
  L.state(); tick();
}
function stop() { if (L.rec) endRec(false); L.on = false; L.vis.length = 0; eng && eng.silence(); L.state(); }

const mark = () => { L.undo.push(JSON.stringify(S.tracks.map(t => t.ev))); if (L.undo.length > 40) L.undo.shift(); };
function undo() {
  if (!L.undo.length || L.rec) return;
  JSON.parse(L.undo.pop()).forEach((ev, i) => S.tracks[i].ev = ev); save(); L.changed();
}
function record() {
  if (L.rec) return endRec(false);
  mark();
  L.rec = { state: 'wait', track: S.sel, cycle: 0, got: 0, open: new Set() };
  if (L.on) L.rec.cycle = Math.max(0, Math.floor(heard() / LEN) + 1); else play(4);
  L.state();
}
function endRec(advance) {
  const r = L.rec; if (!r) return;
  for (const n of [...r.open]) seal(n);
  L.rec = null;
  if (!r.got) L.undo.pop();
  else if (advance) { const k = S.tracks.findIndex((t, i) => i > r.track && !t.ev.length); if (k >= 0) S.sel = k; }
  save(); L.changed(); L.state();
}
// Where a sound made right now lands in the take, or null if we are not recording
function place() {
  const r = L.rec; if (!r) return null;
  const b = heard() - r.cycle * LEN;
  return b < -.3 || b >= LEN ? null : Math.max(0, b);
}
function keep(e) { const r = L.rec; e.skip = r.cycle; S.tracks[r.track].ev.push(e); r.got++; save(); L.changed(); }

function hit(name, s = name, rate = 1) {
  wake(); eng.hit(eng.face, eng.ctx.currentTime, name, rate);
  const t = place(); if (t !== null) keep({ n: name, t, d: 0, s });
}
// A held note. Returns a handle with bend(cents) and off().
function noteOn(s, f, voice = S.voice) {
  wake();
  const e = { s, f, v: voice, tone: S.tone, wob: S.wob, long: S.long };
  const n = { v: eng.voice(eng.face, eng.ctx.currentTime, e), e: null };
  const t = place();
  if (t !== null) { n.e = { ...e, f: f.map(x => x / S.rate), t, p: [] }; L.rec.open.add(n); }
  let last = 0;
  n.bend = c => {
    n.v.bend(c);
    if (n.e && performance.now() - last > 30) { last = performance.now(); n.e.p.push([+Math.max(0, heard() - L.rec.cycle * LEN - n.e.t).toFixed(3), Math.round(c)]); }
  };
  n.off = () => { n.v.release(); seal(n); };
  return n;
}
function seal(n) {
  if (!n.e || !L.rec) return;
  const e = n.e; n.e = null; L.rec.open.delete(n);
  e.d = Math.max(.08, Math.min(LEN, heard() - L.rec.cycle * LEN) - e.t); if (!e.p.length) delete e.p;
  keep(e);
}

async function renderWav(passes = 2) {
  const sr = 44100, secs = passes * LEN / bps(), ctx = new OfflineAudioContext(2, (secs + 3.5) * sr | 0, sr), E = new Engine(ctx);
  E.setFx(S.fx, S.bpm); S.tracks.forEach((t, i) => E.setTrack(i, t));
  const saved = S.tracks.map(t => t.ev); S.tracks.forEach(t => t.ev = t.ev.map(e => ({ ...e, skip: -1 })));
  try { emit(E, 0, passes * LEN - 1e-6, b => .15 + b / bps()); } finally { S.tracks.forEach((t, i) => t.ev = saved[i]); }
  return wavBlob(await ctx.startRendering());
}

function demoTune() {
  const T = [[], [], [], [], []], mt = m => 440 * 2 ** ((m - 69) / 12), hum = { v: 0, tone: .4, wob: .3, long: 1 }, box = { v: 2, tone: .35, wob: .1, long: 1 };
  const roots = [57, 53, 48, 55], ch = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]], tooth = [5, 4, 1, 5];
  roots.forEach((r, b) => {
    const o = b * 4;
    for (const t of [0, 1.5, 2.5]) T[0].push({ n: 'kick', t: o + t, d: 0, s: 'kick' });
    for (const t of [1, 3]) T[0].push({ n: 'snare', t: o + t, d: 0, s: 'snare' });
    for (let i = 0; i < 8; i++) T[1].push({ n: i === 7 ? 'shaker' : 'hat', t: o + i / 2 + (i % 2 ? .07 : 0), d: 0, s: i === 7 ? 'shaker' : 'hat' });
    [[0, 1.3, 0], [1.5, .8, 0], [2.5, .5, 7], [3.25, .6, 12]].forEach(([t, d, k]) => T[2].push({ s: 'w' + (b * 2 + (k ? 3 : 0)) % 10, t: o + t, d, f: [mt(r - 12 + k)], v: 3, tone: .5, wob: .1, long: 0 }));
    T[3].push({ s: 'c' + tooth[b], t: o, d: 3.6, f: ch[b].map(mt), ...hum });
  });
  [[0, 76, 5], [1, 72, 0], [1.75, 74, 1], [2.5, 76, 2], [4, 77, 3], [5, 72, 0], [6.5, 69, 5], [8, 67, 4], [9, 72, 0], [9.75, 76, 2], [10.5, 79, 4], [12, 74, 1], [13.5, 71, 6], [14.5, 74, 1]].forEach(([t, m, k]) => T[4].push({ s: 'w' + k, t, d: .7, f: [mt(m)], ...box }));
  return T;
}
