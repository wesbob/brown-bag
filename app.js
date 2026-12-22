'use strict';
// Wiring: touch, keys, panel, and the frame loop.
const say = t => { $('say').textContent = t; };
const hz = s => 440 * 2 ** ((60 + s + S.oct * 12 - 69) / 12);
const HELP = {
  tone: () => `Left eye, tone ${Math.round(S.tone * 100)}. Drag to turn, tap to blink.`, wob: () => `Right eye, wobble ${Math.round(S.wob * 100)}. Drag to turn, tap to blink.`,
  oct: () => `Left brow: ${['low', 'middle', 'high'][S.oct + 1]} octave.`, voice: () => `Right brow: ${VOICES[S.voice]} voice.`, long: () => S.long ? 'Chin: long notes.' : 'Chin: short notes.',
  nose: () => 'Nose: honk. Drag it to bend the note.', tongue: () => 'Tongue: slide sideways to glide.',
};
const help = id => HELP[id] ? HELP[id]() : id[0] === 'c' && CHORDS[id[1]] ? `Bottom tooth: ${CHORDS[id[1]][0]} chord, ${VOICES[S.voice]}.` : teeth[id] ? `Tooth: ${NAMES[teeth[id].semi[0] % 12]}, ${VOICES[S.voice]}.` : (DRUMS.find(d => d[0] === id) || [])[1] + '.';
const knobA11y = () => eyes.forEach(e => e.g.setAttribute('aria-valuenow', Math.round(S[e.id] * 100)));

const flash = (id, ms = 130) => { act[id] = now + ms / 1000; };
const toothOn = id => { press[id] = (press[id] || 0) + 1; bump = Math.min(bump + 8, 16); return noteOn(id, teeth[id].semi.map(hz)); };
const letGo = id => { press[id] = Math.max(0, (press[id] || 1) - 1); };
function tap(id) { // parts that fire once
  if (id === 'tone') { hit('plink'); press.toneBlink = now + .2; }
  else if (id === 'wob') { hit('boing'); press.wobBlink = now + .28; }
  else if (id === 'oct') { S.oct = S.oct === 1 ? -1 : S.oct + 1; hit('clack', 'oct', .8 + S.oct * .25); save(); }
  else if (id === 'voice') { S.voice = (S.voice + 1) % 4; hit('clack', 'voice', 1 + S.voice * .15); save(); }
  else if (id === 'long') { S.long = +!S.long; chin.setAttribute('aria-pressed', !!S.long); hit('clack', 'long', S.long ? .6 : .75); save(); }
  else hit(id);
  flash(id); say(help(id));
}
function turn(id, v) {
  const a = Math.round(S[id] * 24); S[id] = clamp(v, 0, 1);
  if (Math.round(S[id] * 24) !== a) hit('tick', id, .8 + S[id] * .6);
  knobA11y(); save(); say(help(id));
}

/* ---------- pointers ---------- */
const ptr = new Map(), partAt = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-part]')?.dataset.part;
const tongueCents = (e, p) => (e.clientX - p.x) / k * 3.2;
const drop1 = p => { p.n && p.n.off(); p.n = null; if (p.id && p.held) letGo(p.id); p.held = false; };
function grab(p, id, e) {
  p.id = id;
  if (teeth[id]) { p.n = toothOn(id); p.held = true; }
  else if (id === 'tongue') {
    const x = (e.clientX - svg.getBoundingClientRect().left) / k - 500;
    p.x = e.clientX; p.n = noteOn('tongue', [hz(clamp(x / 26 + 7, -6, 20))]); p.held = true; press.tongue = (press.tongue || 0) + 1;
  } else if (id === 'nose') { p.n = noteOn('nose', [hz(-5)], HONK); p.held = true; press.nose = (press.nose || 0) + 1; }
  else if (id === 'tone' || id === 'wob') { p.v = S[id]; p.moved = false; p.held = true; press[id] = (press[id] || 0) + 1; }
  else tap(id);
  say(help(id));
}
svg.addEventListener('pointerdown', e => {
  const id = e.target.closest('[data-part]')?.dataset.part; if (!id || e.button) return;
  e.preventDefault(); wake(); try { svg.setPointerCapture(e.pointerId); } catch {}
  const p = { x: e.clientX, y: e.clientY }; ptr.set(e.pointerId, p); grab(p, id, e);
});
svg.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (p.id === 'tone' || p.id === 'wob') { if (p.moved ||= Math.hypot(dx, dy) > 5) turn(p.id, p.v + (dx - dy) / 220); }
  else if (p.id === 'nose') { press.nosePull = [clamp(dx / k, -90, 90) * .6, clamp(dy / k, -90, 90) * .6]; p.n?.bend(clamp((dx - dy) / k * 6, -1200, 1200)); }
  else if (p.id === 'tongue') p.n?.bend(tongueCents(e, p));
  else if (!p.id || teeth[p.id]) { const id = partAt(e); if (id !== p.id && (!id || teeth[id])) { drop1(p); p.id = null; if (id) grab(p, id, e); } }
});
const up = e => {
  const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId);
  const { id } = p; drop1(p); if (id === 'nose') press.nosePull = null;
  if ((id === 'tone' || id === 'wob') && !p.moved && e.type === 'pointerup') tap(id);
};
svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
svg.addEventListener('contextmenu', e => e.preventDefault());
svg.addEventListener('pointerover', e => { const id = e.target.closest('[data-part]')?.dataset.part; if (id && !ptr.size && e.pointerType === 'mouse') say(help(id)); });
svg.addEventListener('wheel', e => { const id = e.target.closest('[data-knob]')?.dataset.part; if (id && eng) { e.preventDefault(); turn(id, S[id] - Math.sign(e.deltaY) * .03); } }, { passive: false });
addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(); mouse = [clamp((e.clientX - r.left - r.width / 2) / r.width * 1.8, -1, 1), clamp((e.clientY - r.top - r.height * .32) / r.height * 1.8, -1, 1), now]; });

/* ---------- computer keys ---------- */
const KEYS = {}; [...'asdfghjkl;'].forEach((c, i) => KEYS[c] = 'w' + i); [...'wetyuop'].forEach((c, i) => KEYS[c] = 'b' + i); [...'zxcvbn'].forEach((c, i) => KEYS[c] = 'c' + i); DRUMS.forEach(d => KEYS[d[5]] = d[0]); KEYS.q = 'nose';
const held = new Map(); // a held tooth key sounds again whenever his mouth opens
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) { if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); } return; }
  const f = document.activeElement, pt = f?.dataset?.part, key = e.key.toLowerCase();
  if (pt && (key === 'enter' || key === ' ')) { e.preventDefault(); if (e.repeat) return; if (pt === 'nose') { const n = noteOn('nose', [hz(-5)], HONK); flash('nose', 300); setTimeout(() => n.off(), 300); } else tap(pt); return; }
  if ((pt === 'tone' || pt === 'wob') && key.startsWith('arrow')) { e.preventDefault(); return turn(pt, S[pt] + (key === 'arrowup' || key === 'arrowright' ? .04 : -.04)); }
  if (key === ' ') { if (f?.tagName === 'BUTTON') return; e.preventDefault(); if (!e.repeat) L.on ? stop() : play(); return; }
  if (e.repeat) return;
  if (key === 'r') return record();
  const id = KEYS[key]; if (!id) return;
  wake();
  if (teeth[id]) { held.set(key, { id, n: null }); if (!shown(id)) say('His mouth is in the way. Keep holding, or press Say ahh.'); }
  else if (id === 'nose') { press.nose = (press.nose || 0) + 1; held.set(key, { id, n: noteOn('nose', [hz(-5)], HONK) }); }
  else tap(id);
  bite();
});
const lift = key => { const h = held.get(key); if (!h) return; held.delete(key); if (h.n) { h.n.off(); letGo(h.id); } };
addEventListener('keyup', e => lift(e.key.toLowerCase()));
addEventListener('blur', () => { [...held.keys()].forEach(lift); if (eng) eng.stutter(-1); });

function bite() { // the mouth decides which held teeth can sound
  for (const h of held.values()) if (teeth[h.id]) {
    const ok = shown(h.id);
    if (ok && !h.n) { h.n = toothOn(h.id); say(help(h.id)); } else if (!ok && h.n) { h.n.off(); h.n = null; letGo(h.id); }
  }
  for (const p of ptr.values()) if (p.n && (teeth[p.id] || p.id === 'tongue') && !shown(p.id)) { drop1(p); p.id = null; }
}

/* ---------- panel ---------- */
const press2 = (b, on) => b.setAttribute('aria-pressed', !!on);
const rows = S.tracks.map((_, i) => {
  const r = document.createElement('div'); r.className = 'tr';
  r.innerHTML = `<button class="num" aria-label="Pick track ${i + 1}">${i + 1}</button><div class="lane"></div><button class="mute" aria-label="Mute track ${i + 1}">Mute</button><button class="send" aria-label="Send track ${i + 1} through the effects" title="Send this track through the effects">FX</button>`;
  $('tracks').appendChild(r); const [num, lane, mute, send] = r.children;
  num.onclick = lane.onclick = () => { if (!L.rec) { S.sel = i; save(); panel(); } };
  mute.onclick = () => { S.tracks[i].mute = !S.tracks[i].mute; sync(i); }; send.onclick = () => { S.tracks[i].fx = !S.tracks[i].fx; sync(i); };
  return { r, num, lane, mute, send };
});
const sync = i => { eng && eng.setTrack(i, S.tracks[i]); save(); panel(); };
const ROW = { kick: .85, snare: .6, clap: .6, hat: .15, shaker: .3, crinkle: .3, bell: .1 };
function lanes() {
  rows.forEach(({ lane }, i) => lane.replaceChildren(...S.tracks[i].ev.map(e => {
    const n = document.createElement('i'), y = e.f ? clamp(1 - Math.log2(e.f[0] / 65) / 5, .05, .9) : ROW[e.n] ?? .45;
    n.style.cssText = `left:${e.t / LEN * 100}%;width:${e.d / LEN * 100}%;top:${y * 82}%`; return n;
  })));
  $('undo').disabled = !L.undo.length || !!L.rec; $('demo').hidden = S.tracks.some(t => t.ev.length);
}
const fill = (inp, out, txt) => { inp.style.setProperty('--f', (inp.value - inp.min) / (inp.max - inp.min) * 100 + '%'); if (out) out.textContent = txt ?? Math.round(inp.value * 100); };
function panel() {
  rows.forEach((o, i) => { const t = S.tracks[i]; o.r.classList.toggle('sel', i === S.sel); o.r.classList.toggle('muted', t.mute); press2(o.num, i === S.sel); press2(o.mute, t.mute); press2(o.send, t.fx); });
  $('vol').value = S.tracks[S.sel].vol; $('volName').textContent = 'Track ' + (S.sel + 1); fill($('vol'), $('volOut'));
  $('bpm').value = S.bpm; fill($('bpm'), $('bpmOut'), S.bpm); press2($('click'), S.click); press2($('snap'), S.snap);
  for (const n of document.querySelectorAll('[data-fx]')) { n.value = S.fx[n.dataset.fx]; fill(n, n.nextElementSibling); }
  for (const b of $('speed').children) press2(b, +b.dataset.v === S.rate); for (const b of $('tape').children) press2(b, +b.dataset.v === S.rev);
}
function transport() {
  press2($('play'), L.on); $('play').textContent = L.on ? 'Stop' : 'Play';
  const r = L.rec; press2($('rec'), r?.state === 'on'); $('rec').classList.toggle('wait', r?.state === 'wait');
  $('rec').textContent = !r ? 'Record' : r.state === 'on' ? 'Recording' : 'Get ready';
  rows.forEach((o, i) => o.r.classList.toggle('recording', !!r && r.track === i)); lanes(); panel();
  if (r?.state === 'wait') say(`Track ${r.track + 1} starts recording on the next bar one.`); else if (r) say(`Recording track ${r.track + 1}.`);
}
L.changed = lanes; L.state = transport;
$('play').onclick = () => L.on ? stop() : play(); $('rec').onclick = record; $('undo').onclick = undo;
$('click').onclick = () => { S.click = !S.click; save(); panel(); }; $('snap').onclick = () => { S.snap = !S.snap; save(); panel(); };
$('clear').onclick = () => { if (L.rec || !S.tracks[S.sel].ev.length) return; mark(); S.tracks[S.sel].ev = []; save(); lanes(); };
$('demo').onclick = () => { mark(); demoTune().forEach((ev, i) => S.tracks[i].ev = ev); S.sel = 5; S.click = false; save(); if (!L.on) play(); else transport(); say('Now play along. Track 6 is free.'); };
$('bpm').oninput = e => { rebase(() => S.bpm = +e.target.value); eng && eng.setFx(S.fx, S.bpm); save(); fill(e.target, $('bpmOut'), S.bpm); };
$('vol').oninput = e => { S.tracks[S.sel].vol = +e.target.value; eng && eng.setTrack(S.sel, S.tracks[S.sel]); save(); fill(e.target, $('volOut')); };
for (const n of document.querySelectorAll('[data-fx]')) n.oninput = () => { S.fx[n.dataset.fx] = +n.value; eng && eng.setFx(S.fx, S.bpm); save(); fill(n, n.nextElementSibling); };
$('speed').onclick = e => { const v = +e.target.dataset?.v; if (!v || L.rec) return; rebase(() => S.rate = v); save(); panel(); };
$('tape').onclick = e => { if (e.target.dataset?.v === undefined || L.rec) return; S.rev = +e.target.dataset.v; save(); panel(); };
for (const b of $('stut').children) {
  const on = e => { if (e.type === 'keydown' && (e.repeat || (e.key !== ' ' && e.key !== 'Enter'))) return; e.preventDefault(); e.stopPropagation(); wake().stutter(+b.dataset.v); press2(b, 1); try { b.setPointerCapture(e.pointerId); } catch {} };
  const off = () => { eng && eng.stutter(-1); press2(b, 0); };
  b.onpointerdown = b.onkeydown = on; b.onpointerup = b.onpointercancel = b.onkeyup = b.onblur = off; b.oncontextmenu = e => e.preventDefault(); press2(b, 0);
}
$('ahh').onclick = () => { ahh = ahh > now ? 0 : now + (L.on ? LEN / 2 / bps() : 8); say(ahh ? 'Ahhhh. Quick, play his teeth.' : 'He is back to his old tricks.'); };
$('labels').onclick = () => { const on = $('labels').getAttribute('aria-pressed') !== 'true'; press2($('labels'), on); chipsShow(on); document.querySelector('main').classList.toggle('keys', on); };
const chipsShow = on => chips.forEach(c => c.style.display = on ? '' : 'none');
addEventListener('click', e => { if (e.detail && e.target.closest('button')) document.activeElement?.blur(); });
addEventListener('change', e => { if (e.target.type === 'range') e.target.blur(); });

function tidyAway() { // both bars can be folded out of the way, and stay that way next time
  const m = document.querySelector('main'); m.classList.toggle('solo', !!S.noPanel); m.classList.toggle('nobar', !!S.noBar);
  for (const [id, off, what] of [['hidePanel', S.noPanel, 'controls'], ['hideBar', S.noBar, 'bottom bar']]) { $(id).setAttribute('aria-expanded', !off); $(id).title = `${off ? 'Show' : 'Hide'} ${what}`; $(id).setAttribute('aria-label', $(id).title); }
  size();
}
$('hidePanel').onclick = () => { S.noPanel = !S.noPanel; save(); tidyAway(); };
$('hideBar').onclick = () => { S.noBar = !S.noBar; save(); tidyAway(); };

(async () => {
  // Inside Claude the page saves through its downloads feature; on an ordinary website the browser does it.
  const viaLink = { async save({ filename, data }) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } };
  const dl = window.claude ? await window.claude.use?.('downloads') : viaLink; if (!dl) return;
  const b = $('wav'); b.hidden = false;
  b.onclick = async () => {
    if (!S.tracks.some(t => t.ev.length && !t.mute)) return say('Record something first.');
    b.disabled = true; b.textContent = 'Mixing';
    try { await dl.save({ filename: 'brown-bag.wav', data: await renderWav() }); say('Saved your loop, played twice.'); } catch { say('The WAV was not saved.'); }
    b.disabled = false; b.textContent = 'Save WAV';
  };
})();

/* ---------- go ---------- */
let prev = 0, skyAt = -1;
function frame(ms) {
  const t = ms / 1000; let beat = null;
  if (L.on) {
    beat = heard(); const p = (((beat % LEN) + LEN) % LEN) / LEN; $('tracks').style.setProperty('--p', S.rev && !L.rec ? 1 - p : p); $('tracks').style.setProperty('--on', beat < 0 ? 0 : .9);
    const c = eng.ctx.currentTime; L.vis = L.vis.filter(v => { if (v.t > c) return true; act[v.s] = Math.max(act[v.s] || 0, t + v.end - v.t); if (v.s[0] === 'c' || v.s[0] === 'w') bump = Math.min(bump + 5, 14); return false; });
  } else $('tracks').style.setProperty('--on', 0);
  drawFace(t, t - prev, beat); bite(); prev = t;
  press2($('ahh'), ahh > t);
  if (t - skyAt > .25) { skyAt = t; drawSky(t); }
  requestAnimationFrame(frame);
}
tidyAway(); chipsShow(false); knobA11y(); chin.setAttribute('aria-pressed', !!S.long); lanes(); panel(); requestAnimationFrame(frame);
