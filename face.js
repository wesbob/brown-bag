'use strict';
// The bag: painted once to a canvas, then bent in strips every frame. The face on top is SVG so each part can be touched.
const W = 1000, H = 920, INK = '#1f1714', calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;

/* ---------- ink and paint ---------- */
// Flat, matte colours and brushed ink lines, like a hand-painted cel. No highlights anywhere.
const TONE = { base: '#cfa977', light: '#dfbf90', shade: '#ae8453', side: '#be9560', deep: '#96703f', inside: '#54381f' };
let boilN = 0; const boilers = []; // the ink is redrawn a few times a second with tiny differences, as if by hand
const wob = (d, amp) => d.replace(/-?\d+(\.\d+)?/g, n => (+n + (rand() - .5) * 2 * amp).toFixed(1));
const boil = (n, amp = .9, make) => { const d = make ? null : n.getAttribute('d'); boilers.push([n, [0, 1, 2].map(i => make ? make(i) : i ? wob(d, amp) : d)]); n.setAttribute('d', boilers.at(-1)[1][0]); return n; };
// A brush stroke that swells and tapers, like an inked line. at(t) gives a point, thick(t) half the width there.
function brush(at, thick, n = 14) {
  let a = '', b = '';
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = at(t), [x1, y1] = at(Math.min(1, t + .02)), [x0, y0] = at(Math.max(0, t - .02)), l = Math.hypot(x1 - x0, y1 - y0) || 1, w = thick(t) * (1 + .09 * Math.sin(t * 8 + boilN * 2.1)), nx = -(y1 - y0) / l * w, ny = (x1 - x0) / l * w;
    a += `${i ? 'L' : 'M'}${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`; b = `L${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}` + b;
  }
  return a + b + 'Z';
}
// An inked outline round an oval, heavier on the shaded side
const ring = (rx, ry, w) => i => {
  let a = '', b = '';
  for (let j = 0; j <= 48; j++) { const t = j / 48 * Math.PI * 2, x = Math.cos(t), y = Math.sin(t), o = w * (.8 + .34 * Math.cos(t - .85) + .1 * Math.sin(t * 3 + i * 2.1)); a += `${j ? 'L' : 'M'}${((rx + o) * x).toFixed(1)} ${((ry + o) * y).toFixed(1)}`; b += `${j ? 'L' : 'M'}${((rx - .5) * x).toFixed(1)} ${((ry - .5) * y).toFixed(1)}`; }
  return a + 'Z' + b + 'Z';
};
// The flat second tone on the side away from the sun
const lune = (rx, ry, t = .3, dir = .85, spread = 1.75) => {
  let a = '', b = '';
  for (let j = 0; j <= 26; j++) { const q = j / 26 * 2 - 1, g = dir + q * spread, m = 1 - t * Math.cos(q * Math.PI / 2) ** .8; a += `${j ? 'L' : 'M'}${(rx * Math.cos(g)).toFixed(1)} ${(ry * Math.sin(g)).toFixed(1)}`; b = `L${(rx * m * Math.cos(g)).toFixed(1)} ${(ry * m * Math.sin(g)).toFixed(1)}` + b; }
  return a + b + 'Z';
};

/* ---------- the bag ---------- */
const TX = -30, TY = -130, TW = 1160, TH = 1040, Q = 1.7, tex = document.createElement('canvas'); tex.width = TW * Q; tex.height = TH * Q;
(function paintBag() {
  const c = tex.getContext('2d'); c.scale(Q, Q); c.translate(-TX, -TY); c.lineJoin = c.lineCap = 'round';
  const curve = (p, n = 10) => { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], d = p[i + 1], e = p[Math.min(p.length - 1, i + 2)]; for (let j = 0; j < n; j++) { const t = j / n, f = m => .5 * (2 * b[m] + (d[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * d[m] - e[m]) * t * t + (3 * b[m] - a[m] - 3 * d[m] + e[m]) * t ** 3); o.push([f(0), f(1)]); } } o.push(p.at(-1)); return o; };
  const path = p => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); }, fill = (p, col, a = 1) => { path(p); c.closePath(); c.globalAlpha = a; c.fillStyle = col; c.fill(); c.globalAlpha = 1; };
  const normal = (p, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const ink = (p, w) => { const f = typeof w === 'number' ? t => w * (.75 + .25 * Math.sin(t * 9 + p[0][0])) : w, A = [], B = []; p.forEach(([x, y], i) => { const [nx, ny] = normal(p, i), o = f(i / (p.length - 1)); A.push([x + nx * o, y + ny * o]); B.unshift([x - nx * o, y - ny * o]); }); fill(A.concat(B), INK); };
  const zig = (x0, y0, x1, y1, n, amp, bow = 0) => Array.from({ length: 2 * n + 1 }, (_, i) => { const t = i / (2 * n); return [mix(x0, x1, t) + (i % (2 * n) ? (rand() - .5) * 3 : 0), mix(y0, y1, t) + bow * Math.sin(t * Math.PI) + (i % 2 ? -amp : amp * .5) * (.9 + rand() * .25)]; });
  const edge = (p, w) => { path(p); c.lineWidth = w; c.strokeStyle = INK; c.stroke(); };

  // Left, right and back corners of the sack, with the little dents paper gets from being carried
  const L = curve([[58, -14], [74, 96], [66, 236], [82, 312], [60, 398], [72, 560], [54, 706], [50, 812], [60, 876]]), R = curve([[940, -14], [928, 110], [942, 236], [922, 306], [944, 392], [932, 566], [950, 712], [950, 818], [940, 884]]);
  const B = curve([[1068, -62], [1060, 90], [1074, 250], [1054, 336], [1072, 440], [1060, 610], [1076, 742], [1066, 838]]), F = curve([[974, -42], [986, 170], [976, 400], [994, 580], [1004, 688]]);
  const front = [...zig(58, -14, 418, -10, 11, 11, -5), ...curve([[424, -14], [440, 26], [500, 44], [560, 26], [576, -14]]), ...zig(582, -10, 940, -14, 11, 11, -5)], back = zig(184, -64, 1068, -62, 26, 10, -6), s1 = zig(940, -14, 974, -42, 2, 7), s2 = zig(974, -42, 1068, -62, 4, 8), base = curve([[60, 876], [260, 888], [500, 884], [740, 890], [940, 884]]);

  // Looking down into the open top
  fill([...back, [930, 40], [110, 40], [58, -14]], TONE.deep); fill([[58, -14], [184, -64], [214, 40], [110, 40]], TONE.inside); fill([[180, 40], [204, -30], [420, -38], [700, -30], [960, -38], [930, 40]], TONE.inside);
  edge([[58, -14], ...back], 9); ink([[184, -60], [196, -30], [202, 10]], t => 3.4 * (1 - t));

  // The folded side
  const rR = [...R].reverse(), rF = [...F].reverse();
  fill([...s1, ...F, [940, 884], ...rR], TONE.deep); fill([...s2, ...B, [1004, 688], ...rF], TONE.side); fill([[1004, 688], [1066, 838], [940, 884]], TONE.shade);
  c.save(); path([...s2, ...B, [1004, 688], ...rF]); c.closePath(); c.clip(); fill([[1068, 300], [1006, 330], [1062, 372]], TONE.shade); fill([[1070, 560], [1014, 610], [1066, 650]], TONE.shade); c.restore();
  ink(F, t => 2.6 + 2 * (1 - t)); ink(curve([[1004, 688], [980, 770], [944, 876]]), t => 1 + 3 * t); ink(curve([[1004, 688], [1036, 752], [1064, 834]]), t => 1 + 3 * t);
  ink(curve([[1066, 304], [1030, 318], [1004, 332]]), t => 3.4 * (1 - t)); ink(curve([[1068, 566], [1036, 582], [1012, 612]]), t => 3 * (1 - t));
  edge(s1, 8); edge(s2, 8); ink(B, 6.5); ink([[1068, 836], [1010, 860], [940, 886]], 6.5);

  // The front
  const body = [...front, ...R, ...[...base].reverse(), ...[...L].reverse()];
  fill(body, TONE.base); c.save(); path(body); c.closePath(); c.clip();
  // broad planes of light and shade where the paper has buckled
  for (const [p, col, a] of [[[[40, -40], [236, -40], [170, 118], [72, 262], [40, 262]], 'light', .75], [[[236, -40], [330, -40], [306, 92], [170, 118]], 'light', .3], [[[960, -40], [820, -40], [868, 142], [960, 262]], 'shade', .5], [[[820, -40], [700, -40], [742, 84], [868, 142]], 'shade', .2], [[[600, -40], [700, -40], [742, 84], [620, 66]], 'light', .5],
    [[[40, 640], [128, 694], [282, 708], [226, 806], [40, 806]], 'light', .6], [[[282, 708], [470, 770], [430, 806], [226, 806]], 'light', .28], [[[960, 600], [868, 694], [722, 712], [790, 806], [960, 806]], 'shade', .42], [[[722, 712], [560, 772], [610, 806], [790, 806]], 'shade', .2], [[[40, 262], [72, 262], [128, 330], [96, 470], [40, 520]], 'shade', .22], [[[960, 300], [900, 330], [912, 470], [960, 560]], 'light', .35]]) fill(p, TONE[col], a);
  fill([[40, 806], [330, 815], [690, 815], [960, 806], [960, 920], [40, 920]], TONE.shade, .62); // the turned-up bottom
  // A fold: brushed line, dark plane on one side and light on the other
  const fold = (x0, y0, cx, cy, x1, y1, w, flip = 1) => {
    const p = Array.from({ length: 19 }, (_, i) => { const t = i / 9; return t < 1 ? [mix(x0, cx, t), mix(y0, cy, t)] : [mix(cx, x1, t - 1), mix(cy, y1, t - 1)]; }), off = k => p.map(([x, y], i) => { const [nx, ny] = normal(p, i), o = k * flip * Math.sin(Math.PI * (.12 + i / 18 * .88)) ** .7; return [x + nx * o, y + ny * o]; });
    fill(p.concat(off(w).reverse()), TONE.shade); fill(p.concat(off(-w * .55).reverse()), TONE.light); ink(p, t => .5 + 4 * (1 - t) ** .8);
  };
  [[72, 270, 118, 318, 186, 300, 20], [58, 640, 128, 694, 282, 708, 28], [128, 694, 150, 742, 136, 796, 12], [932, 270, 880, 316, 816, 302, 20, -1], [944, 600, 868, 694, 722, 712, 28, -1], [868, 694, 842, 744, 862, 798, 12, -1],
    [196, -4, 206, 62, 170, 128, 18, -1], [312, -6, 300, 30, 318, 72, 10, -1], [700, -6, 716, 34, 698, 78, 10, -1], [826, -4, 818, 66, 852, 132, 18, -1], [330, 884, 350, 852, 338, 822, 10], [668, 888, 650, 856, 664, 822, 10]].forEach(f => fold(...f));
  ink(curve([[52, 802], [180, 811], [356, 815]]), t => .4 + 4.2 * (1 - t)); ink(curve([[950, 806], [800, 813], [640, 816]]), t => .4 + 4.2 * (1 - t)); ink([[430, 816], [500, 817], [560, 816]], t => 1.6 * Math.sin(t * Math.PI));
  // Kraft paper: faint ribs from the mill, uneven paint, a few flecks. All very quiet.
  c.lineWidth = 1.5; for (let x = 44; x < 960; x += 4) { c.globalAlpha = .028; c.strokeStyle = '#5a3514'; c.beginPath(); c.moveTo(x, -40); c.lineTo(x, 900); c.stroke(); }
  for (let i = 0; i < 46; i++) { const x = rand() * W, y = rand() * 900, r = 60 + rand() * 120, g = c.createRadialGradient(x, y, 0, x, y, r), k = rand() < .5 ? '110,66,30' : '250,220,170'; g.addColorStop(0, `rgba(${k},.09)`); g.addColorStop(1, `rgba(${k},0)`); c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  c.fillStyle = '#7a4e28'; for (let i = 0; i < 150; i++) { c.globalAlpha = .14 + rand() * .2; c.beginPath(); c.ellipse(rand() * W, rand() * 900, .8 + rand() * 1.6, .6 + rand() * .6, rand() * 3, 0, 7); c.fill(); }
  c.globalAlpha = 1; c.restore();
  edge(front, 8.5); ink(L, t => 5 + 1.4 * Math.sin(t * 14)); ink(R, t => 3.6 + 1.2 * Math.sin(t * 11)); ink(base, t => 7.5 + 1.5 * Math.sin(t * 8));
})();

/* ---------- how the paper bends ---------- */
let now = 0, br = 0, jaw = 0, k = 1, dt = .016;
const big = {}; // every moving value is a little spring, so things overshoot and settle
const pop = (s, target, st = 420, da = 17) => { const b = big[s] ||= { x: target, v: 0 }; b.v += ((target - b.x) * st - b.v * da) * dt; b.x += b.v * dt; return b.x; };
const P = { lean: 0, tip: 0, sq: 0, yaw: 0, puff: 0, cheek: 0, pull: 0, nod: 0, cw: 215 };
const hump = (d, r) => Math.exp(-(d * d) / (r * r));
function bend(x, y) {
  const h = (H - y) / H, u = (x - 500) / 440, mid = 1 - Math.min(1, u * u), belly = hump(y - 600, 210);
  let X = 500 + (x - 500) * (1 + P.puff * .012 * (.4 + h) + P.sq * .045 + jaw * .04 * belly) + P.lean * h ** 1.4 + P.tip * h ** 5 + P.yaw * 15 * mid;
  let Y = y + P.sq * 30 * h + jaw * 28 * clamp((y - 560) / 180, 0, 1) - P.puff * 5 * h + P.nod * 9 * mid * h + Math.sin(u * 2.6 + br * 1.9) * 4 * h ** 5 + Math.min(1, Math.abs(u) ** 3) * P.puff * 3 * h;
  if (x > 900) X -= P.yaw * 24 * (x - 900) / 170; // the folded side narrows as he turns towards it
  if (y > 380 && y < 780) for (const s of [-1, 1]) { const g = hump(x - 500 - s * (P.cw + 45), 95) * hump(y - 560, 85); Y -= g * P.cheek * 26; X += s * g * P.pull * 13; }
  return [X, Y];
}

/* ---------- drawing the paper ---------- */
const VX = 110, VY = 180, VW = 1300, VH = 1160, NX = 40, NY = 36; // the canvas reaches past the bag on every side
const shade = Array.from({ length: 5 }, () => [0, 0, 1, 1]); // hard-edged shadows the features cast: x, y, rx, ry
const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D A; uniform vec4 sh[5]; uniform float n;
void main(){
  vec2 p = uv * vec2(${TW}., ${TH}.) + vec2(${TX}., ${TY}.);
  vec2 j = vec2(sin(p.y * .045 + n * 2.1) + sin(p.x * .031 + n * 4.), cos(p.x * .04 + n * 3.3) + sin(p.y * .027 + n)) * .55; // the hand-drawn line never sits quite still
  vec4 a = texture(A, uv + j / vec2(${TW}., ${TH}.)); if (a.a < .004) discard;
  float s = 0.;
  for (int i = 0; i < 5; i++) { float d = length((p + j - sh[i].xy) / sh[i].zw), w = fwidth(d) + .001; s = max(s, 1. - smoothstep(1. - w, 1. + w, d)); }
  s *= step(p.y, 884.) * step(p.x, 936.);
  o = vec4(a.rgb * mix(vec3(1.), vec3(.80, .745, .68), s), a.a);
}`;
const VERT = `#version 300 es
layout(location=0) in vec2 rest; layout(location=1) in vec2 pos; out vec2 uv;
void main(){ uv = rest; gl_Position = vec4((pos.x + ${VX}.) / ${VW}. * 2. - 1., 1. - (pos.y + ${VY}.) / ${VH}. * 2., 0., 1.); }`;
const paper = $('paper'); let gl = null, G2 = null, pr = 1;
function startGL() {
  gl = paper.getContext('webgl2', { premultipliedAlpha: true, antialias: false }); if (!gl) return;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.warn(gl.getProgramInfoLog(prog));
  gl.useProgram(prog); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tex); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
  const rest = [], idx = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { rest.push(i / NX, j / NY); if (i < NX && j < NY) { const a = j * (NX + 1) + i; idx.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1); } }
  const buf = (target, data, use) => { gl.bindBuffer(target, gl.createBuffer()); gl.bufferData(target, data, use); };
  buf(gl.ARRAY_BUFFER, new Float32Array(rest), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const pos = new Float32Array((NX + 1) * (NY + 1) * 2); buf(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
  gl.clearColor(0, 0, 0, 0); G2 = { pos, count: idx.length, sh: gl.getUniformLocation(prog, 'sh'), n: gl.getUniformLocation(prog, 'n') };
}
startGL();
paper.addEventListener('webglcontextlost', e => { e.preventDefault(); G2 = null; }); paper.addEventListener('webglcontextrestored', startGL);
const flat = gl ? null : paper.getContext('2d');
function drawPaper() {
  if (flat) { // no WebGL: bend the painting in thin strips instead
    const s = paper.width / VW; flat.setTransform(1, 0, 0, 1, 0, 0); flat.clearRect(0, 0, paper.width, paper.height);
    for (let v = 0, h = 10; v < TH; v += h) { const y = v + TY, [l, a] = bend(TX, y), [r] = bend(TX + TW, y), [l2, b] = bend(TX, y + h); flat.setTransform(s, 0, s * (l2 - l) / (b - a), s, s * (VX + l), s * (VY + a)); flat.drawImage(tex, 0, v * Q, TW * Q, h * Q, 0, 0, r - l, b - a + 1); }
    flat.setTransform(s, 0, 0, s, s * VX, s * VY); flat.globalCompositeOperation = 'source-atop'; flat.fillStyle = 'rgba(80,36,8,.26)'; flat.beginPath();
    for (const [x, y, rx, ry] of shade) { const [X, Y] = bend(x, y); flat.moveTo(X + rx, Y); flat.ellipse(X, Y, rx, ry, 0, 0, 7); } flat.fill(); flat.globalCompositeOperation = 'source-over';
    return;
  }
  if (!G2) return;
  const p = G2.pos; let o = 0;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const [x, y] = bend(TX + i / NX * TW, TY + j / NY * TH); p[o++] = x; p[o++] = y; }
  gl.viewport(0, 0, paper.width, paper.height); gl.clear(gl.COLOR_BUFFER_BIT); gl.bufferSubData(gl.ARRAY_BUFFER, 0, p);
  gl.uniform4fv(G2.sh, shade.flat()); gl.uniform1f(G2.n, boilN); gl.drawElements(gl.TRIANGLES, G2.count, gl.UNSIGNED_SHORT, 0);
}

/* ---------- face parts ---------- */
const svg = $('face');
const el = (tag, at = {}, par = svg) => { const n = document.createElementNS(NS, tag); for (const a in at) n.setAttribute(a, at[a]); par.appendChild(n); return n; };
const part = (id, label, at = {}, par = svg) => el('g', { 'data-part': id, role: 'button', tabindex: 0, 'aria-label': label, ...at }, par);
const EX = 128, EY = 150;
const CREAM = '#f5ecd6', RED = '#c65a43', RED2 = '#983d2e', LID = '#be9560', LID2 = '#9b7343';
el('defs').innerHTML = `<clipPath id="cm" clipPathUnits="userSpaceOnUse"><path id="cmp"/></clipPath><clipPath id="ec" clipPathUnits="userSpaceOnUse"><ellipse rx="${EX}" ry="${EY}"/></clipPath>`;

const act = {}, press = {}; // act: lit until this time (playback), press: held by the player
const lit = s => press[s] || act[s] > now;
// Set a part on the paper. depth slides it further when he turns his head, which is what makes him look solid.
const put = (g, x, y, sx = 1, sy = 1, rot = 0, depth = 0) => {
  const [X, Y] = bend(x, y), [a] = bend(x, y - 14), [b] = bend(x, y + 14);
  g.setAttribute('transform', `translate(${(X + P.yaw * depth).toFixed(2)} ${Y.toFixed(2)}) rotate(${(rot + (a - b) * 1.7).toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
};

// Cheeks and freckles: drums
const DRUMS = [
  ['kick', 'Left cheek: kick drum', 150, 508, 52, '1'], ['snare', 'Right cheek: snare', 850, 508, 52, '2'],
  ['hat', 'Freckle: tick', 108, 392, 16, '3'], ['shaker', 'Freckle: shaker', 152, 418, 18, '4'], ['clap', 'Freckle: clap', 180, 378, 16, '5'],
  ['block', 'Freckle: wood block', 892, 392, 16, '6'], ['bell', 'Freckle: bell', 848, 418, 18, '7'], ['crinkle', 'Freckle: paper crinkle', 820, 378, 16, '8'],
];
const chips = [];
const chip = (par, x, y, t, col = '#fff', ink = INK, size = 24) => { const g = el('g', { class: 'chip', transform: `translate(${x} ${y})`, 'pointer-events': 'none' }, par); const w = Math.max(size * 1.35, t.length * size * .62 + 16); el('rect', { x: -w / 2, y: -size * .72, width: w, height: size * 1.4, rx: size * .6, fill: col, stroke: INK, 'stroke-width': 3 }, g); el('text', { 'text-anchor': 'middle', y: size * .36, 'font-size': size, fill: ink }, g).textContent = t; chips.push(g); };
const drums = DRUMS.map(([id, label, x, y, r, key]) => {
  const g = part(id, label);
  el('circle', { r: r + (r < 30 ? 13 : 4), fill: '#0000' }, g);
  if (r > 30) {
    el('ellipse', { rx: r, ry: r * .92, fill: '#d5745a' }, g); el('path', { d: lune(r, r * .92, .3), fill: '#ab4f3c' }, g); boil(el('path', { fill: INK, 'fill-rule': 'evenodd' }, g), 0, ring(r, r * .92, 6.5));
    for (const i of [-1, 0, 1]) boil(el('path', { d: brush(t => [i * 13 - 9 + 9 * (1 - t), -22 + t * 22 + Math.abs(i) * 3], t => .6 + 2.6 * Math.sin(t * Math.PI)), fill: INK }, g), .5); // blush marks
  } else { el('ellipse', { rx: r, ry: r * .9, fill: '#83502c' }, g); boil(el('path', { fill: INK, 'fill-rule': 'evenodd' }, g), 0, ring(r, r * .9, 4)); }
  chip(g, 0, r > 30 ? 0 : -30, key);
  return { id, x, y, g };
});

// Eyes: pie-cut pupils are the knobs
const eyes = [['tone', 'Left eye: tone knob', 338, -1], ['wob', 'Right eye: wobble knob', 662, 1]].map(([id, label, x, side]) => {
  const g = part(id, label, { 'data-knob': id, role: 'slider', 'aria-valuemin': 0, 'aria-valuemax': 100 });
  const ticks = Array.from({ length: 11 }, (_, i) => { const a = (-135 + i * 27) * Math.PI / 180; return el('line', { class: 'tick', x1: Math.sin(a) * (EX + 17), y1: -Math.cos(a) * (EY + 17), x2: Math.sin(a) * (EX + 28), y2: -Math.cos(a) * (EY + 28), stroke: INK, 'stroke-width': 7, 'stroke-linecap': 'round' }, g); });
  const sag = el('path', { fill: INK }, g);
  el('ellipse', { rx: EX + 3, ry: EY + 3, fill: INK }, g);
  const c = el('g', { 'clip-path': 'url(#ec)' }, g); el('ellipse', { rx: EX, ry: EY, fill: CREAM }, c); el('path', { d: lune(EX, EY, .11, .7, 1.5), fill: '#d8c8a4' }, c);
  const pupil = el('path', { fill: '#15100f' }, c), cast = el('path', { fill: '#6b4a2c', opacity: .34 }, c), low = el('path', { fill: LID, stroke: INK, 'stroke-width': 7 }, c);
  const lid = el('path', { fill: LID }, c), under = el('path', { fill: LID2 }, c), fold = el('path', { fill: INK }, c), edge = el('path', { fill: 'none', stroke: INK, 'stroke-width': 11 }, c);
  boil(el('path', { fill: INK, 'fill-rule': 'evenodd' }, g), 0, ring(EX, EY, 9));
  chip(g, 0, EY * .72, id === 'tone' ? 'Tone' : 'Wobble');
  return { id, x, y: 285, side, g, ticks, sag, pupil, cast, low, lid, under, fold, edge };
});
const brows = [['oct', 'Left brow: octave switch', 338, -1], ['voice', 'Right brow: voice switch', 662, 1]].map(([id, label, x, side]) => {
  const g = part(id, label); el('rect', { x: -110, y: -44, width: 220, height: 78, fill: '#0000' }, g);
  const cast = el('path', { fill: '#50240a', opacity: .26, transform: 'translate(9 15)' }, g), hair = el('path', { fill: INK }, g);
  chip(g, 0, -14, id === 'oct' ? 'Octave' : 'Voice');
  return { id, x, side, g, hair, cast };
});
const nose = part('nose', 'Nose: honk, drag to bend');
el('ellipse', { rx: 74, ry: 60, fill: RED }, nose); boil(el('path', { d: lune(74, 60, .34), fill: RED2 }, nose), 0, () => lune(74, 60, .34));
boil(el('path', { fill: INK, 'fill-rule': 'evenodd' }, nose), 0, ring(74, 60, 7.5));
chip(nose, 0, 4, 'Q');

// Mouth
const mouth = el('g'), underLip = el('path', { fill: '#50240a', opacity: .26 }, mouth), inner = el('g', { 'clip-path': 'url(#cm)' }, mouth);
el('ellipse', { rx: 370, ry: 250, cy: 40, fill: '#2a0f0f' }, inner);
const uvula = el('g', {}, inner); el('path', { d: 'M-190 -60Q-150 74 -34 34Q-20 34 -17 60Q-14 88 0 88Q14 88 17 60Q20 34 34 34Q150 74 190 -60Z', fill: '#6e2a2b', stroke: '#3d1416', 'stroke-width': 5 }, uvula);
const tongue = part('tongue', 'Tongue: slide along it', { tabindex: -1 }, inner), tBody = el('path', { fill: '#cc6853', stroke: INK, 'stroke-width': 7 }, tongue), tDark = el('path', { fill: '#a04838' }, tongue), tLine = el('path', { fill: INK }, tongue);
const lower = el('g', {}, inner), upper = el('g', {}, inner);
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16], CHORDS = [['C', [0, 4, 7]], ['Dm', [2, 5, 9]], ['Em', [4, 7, 11]], ['F', [0, 5, 9]], ['G', [-1, 2, 7]], ['Am', [0, 4, 9]]];
const teeth = {};
const tooth = (par, id, label, x, w, top, bot, r, up) => {
  const g = part(id, label, { tabindex: -1 }, par), a = x - w / 2 + 1.5, b = x + w / 2 - 1.5, s = up ? 1 : -1;
  const shape = el('path', { d: `M${a} ${top}L${b} ${top}L${b - 1} ${bot - r * s}Q${b - 1} ${bot} ${b - r} ${bot + (rand() - .5) * 5}L${a + r} ${bot + (rand() - .5) * 5}Q${a + 1} ${bot} ${a + 1} ${bot - r * s}Z`, fill: CREAM, stroke: INK, 'stroke-width': 6, 'stroke-linejoin': 'round' }, g);
  el('path', { d: `M${b - 10} ${bot - r * s - 6 * s}L${b - 9} ${bot - 62 * s}`, stroke: '#d9c89f', 'stroke-width': 8, 'stroke-linecap': 'round', fill: 'none' }, g);
  boil(shape, .9); teeth[id] = { x, top, bot, g, shape, up }; return g;
};
const NAMES = 'C C# D D# E F F# G G# A A# B'.split(' ');
WHITE.forEach((semi, i) => { const x = -297 + i * 66, u = x / 330; const g = tooth(upper, 'w' + i, `Tooth ${NAMES[semi % 12]}`, x, 66, -190, 26 - 22 * u * u + (i === 3 ? -7 : 0), 15, true); teeth['w' + i].semi = [semi]; chip(g, x, 2 - 22 * u * u, 'ASDFGHJKL;'[i], '#fff', INK, 22); });
[1, 3, 6, 8, 10, 13, 15].forEach((semi, i) => { const x = -297 + [0, 1, 3, 4, 5, 7, 8][i] * 66 + 33, u = x / 330, bot = -36 - 20 * u * u, id = 'b' + i, g = part(id, `Dark tooth ${NAMES[semi % 12]}`, { tabindex: -1 }, upper); const shape = el('path', { d: `M${x - 19} -200L${x + 19} -200L${x + 17} ${bot - 12}Q${x} ${bot + 8} ${x - 17} ${bot - 12}Z`, fill: '#2b2320', stroke: '#17110f', 'stroke-width': 4 }, g); teeth[id] = { x, top: -200, bot, g, shape, up: true, dark: true, semi: [semi] }; chip(g, x, bot - 22, 'WETYUOP'[i], INK, '#fff', 20); });
el('path', { d: 'M-340 -220H340V-138' + Array.from({ length: 10 }, (_, i) => `q-33 -36 -${i === 9 ? 80 : 66} 0`).join('') + 'Z', fill: '#a8493b', stroke: INK, 'stroke-width': 4 }, upper);
CHORDS.forEach(([n, semi], i) => { const x = -205 + i * 82, u = x / 330, g = tooth(lower, 'c' + i, `Bottom tooth: ${n} chord`, x, 82, 210, 10 - 26 * u * u, 18, false); teeth['c' + i].semi = semi; el('text', { x, y: 48 - 26 * u * u, 'text-anchor': 'middle', 'font-size': 22, fill: '#8a7650' }, g).textContent = n; chip(g, x, 42 - 26 * u * u, 'ZXCVBN'[i], '#fff', INK, 22); });
const still = { 'pointer-events': 'none' };
const upShade = el('path', { fill: '#3a1c10', opacity: .36, ...still }, inner), loShade = el('path', { fill: '#2a0d0d', opacity: .22, ...still }, inner);
const lip = el('path', { fill: INK, 'fill-rule': 'evenodd', ...still }, mouth), dimples = el('path', { fill: INK, ...still }, mouth);
const chin = part('long', 'Chin: long notes switch', { 'aria-pressed': 'false' });
el('ellipse', { rx: 46, ry: 30, fill: '#0000' }, chin);
const chinDot = el('ellipse', { rx: 26, ry: 14, fill: '#83502c', stroke: INK, 'stroke-width': 5 }, chin), chinLine = el('path', { d: brush(t => [-36 + 72 * t, -14 - 40 * t * (1 - t)], t => .6 + 3.4 * Math.sin(t * Math.PI)), fill: INK }, chin);
chip(chin, 0, 2, 'Long');

/* ---------- mouth gestures ---------- */
const G = { // half width, upper lip, lower lip, smile, skew, how often
  shut: [215, 0, 2, 34, 0, 4.5], glum: [170, 0, 2, -40, 0, 3], smirk: [205, 0, 8, 26, 34, 2.5],
  grin: [312, 92, 78, 46, 0, 5], sneer: [280, 84, 60, 10, 40, 2], wide: [318, 104, 178, 30, 0, 5], laugh: [322, 78, 188, 64, 0, 4],
  ohh: [128, 104, 140, 0, 0, 2.5], yawn: [220, 122, 186, -14, 0, 2.5], talk: [250, 66, 96, 8, -14, 3], wail: [290, 88, 180, -46, 0, 2], pucker: [66, 24, 30, 0, 0, 1],
};
const OPEN = ['grin', 'wide', 'laugh', 'yawn', 'talk', 'wail', 'sneer', 'ohh'];
const cur = [215, 0, 2, 34, 0], vel = [0, 0, 0, 0, 0];
let antic = 0, from = cur.slice(), gesture = 'grin', nextAt = 0, nextBeat = 0, chew = 0, ahh = 0, bump = 0;
function pick() {
  const shut = !OPEN.includes(gesture), pool = Object.keys(G).filter(n => n !== gesture && (!shut || OPEN.includes(n)));
  let r = Math.random() * pool.reduce((s, n) => s + G[n][5], 0);
  gesture = pool.find(n => (r -= G[n][5]) <= 0) || 'grin';
  antic = now + .1; from = cur.slice(); // wind up the other way first
  chew = Math.random() < .22 && OPEN.includes(gesture) ? 1 : 0;
}
function gestures(beat) {
  if (ahh > now) { gesture = 'wide'; chew = 0; nextAt = now + .3; nextBeat = Math.ceil(beat ?? 0); return; }
  if (beat !== null) { // in time with the loop: he changes his face on a beat
    if (beat >= nextBeat || nextBeat > beat + 9) { pick(); nextBeat = Math.floor(beat) + (OPEN.includes(gesture) ? 2 + (Math.random() * 3 | 0) : 1); nextAt = now + .4; }
  } else { nextBeat = 0; if (now > nextAt) { pick(); nextAt = now + (OPEN.includes(gesture) ? 1.5 + Math.random() * 2.2 : .5 + Math.random() * .7) * (calm.matches ? 2 : 1); } }
}
const M = (i, x) => { // lip heights at x; i=0 upper, 1 lower
  const [w, up, low, smile, skew] = cur, u = clamp(x / Math.max(30, w), -1, 1), base = -smile * u * u + skew * u + smile * .35, s = (1 - Math.abs(u) ** 2.5) ** .62;
  return base + (i ? Math.max(0, low + bump) : -Math.max(0, up)) * s;
};
const jawDrop = () => 30 + Math.max(0, cur[2] + bump - 78) * .82;
function shown(id) { // can this tooth be played right now?
  if (id === 'tongue') return cur[2] > 120;
  const t = teeth[id]; if (!t || Math.abs(t.x) > cur[0] - 14) return false;
  const j = t.up ? 0 : jawDrop(), a = Math.min(t.top, t.bot) + j, b = Math.max(t.top, t.bot) + j;
  return Math.min(M(1, t.x), b) - Math.max(M(0, t.x), a) > 18;
}


/* ---------- expressions ---------- */
const FEEL = { // upper lid, lower lid, brow lift, brow slant (+ is worried), eye size, head nod
  shut: [.27, .02, 0, 5, 0, 0], glum: [.4, .06, -.25, 15, -.02, .7], smirk: [.36, .13, .15, -7, 0, .1], grin: [.2, .17, .35, 0, .01, -.2], sneer: [.42, .16, -.6, -15, -.02, .5], wide: [.07, 0, .85, 2, .05, -.7],
  laugh: [.34, .3, .6, 3, 0, -.9], ohh: [.0, 0, 1.1, 4, .08, -.4], yawn: [.66, .12, .5, 11, -.02, -1], talk: [.2, .04, .2, 3, .01, 0], wail: [.32, .17, .2, 21, 0, -.5], pucker: [.22, .07, .5, 7, .02, .3],
};

/* ---------- frame ---------- */
const bag = $('bag');
let bw = 0, gaze = [0, 0], gazeAt = 0, blinkAt = 2, blinkT = 9, mouse = null, lastBeat = 0;
function size() {
  const s = $('stage').getBoundingClientRect(); if (!s.width) return;
  const r = { width: s.width, height: s.height - (S.noBar ? 8 : 46) }; // room for the buttons under his chin
  k = Math.min(r.width * .97 / 1050, r.height * .985 / 1030); bw = k * W; const bh = k * H; // the whole sack spans x 40 to 1080 and y -80 to 895
  Object.assign(bag.style, { width: bw + 'px', height: bh + 'px', left: r.width / 2 - 560 * k + 'px', top: r.height / 2 - 398 * k + 'px' });
  pr = Math.min(2, devicePixelRatio || 1) * k;
  paper.width = VW * pr; paper.height = VH * pr; Object.assign(paper.style, { left: -VX * k + 'px', top: -VY * k + 'px', width: VW * k + 'px', height: VH * k + 'px' });
}
new ResizeObserver(size).observe($('stage')); size();
const D = (n, d) => n.setAttribute('d', d);

function drawFace(t, delta, beat) {
  now = t; dt = clamp(delta, .001, .033);
  const slow = calm.matches ? 0 : 1, playing = beat !== null && beat >= 0; br = t * slow;
  const bn = slow ? Math.floor(t * 6) % 3 : 0; if (bn !== boilN) { boilN = bn; for (const [n, v] of boilers) n.setAttribute('d', v[bn]); }
  gestures(beat);
  const target = G[gesture];
  for (let i = 0; i < 5; i++) {
    let g = target[i]; if (antic > t && i < 4) g = from[i] - (g - from[i]) * .16;
    if (chew && i === 2) g *= .55 + .45 * Math.sin(t * (beat === null ? 11 : S.bpm / 60 * Math.PI * 2));
    vel[i] += ((g - cur[i]) * 210 - vel[i] * 17.5) * dt; cur[i] += vel[i] * dt;
  }
  bump *= Math.exp(-dt * 9); jaw = clamp((cur[1] + cur[2]) / 280, 0, 1.1);
  const F = FEEL[gesture], f = F.map((v, i) => pop('f' + i, v, 150, 17));

  // Eyes lead, then the head follows. Big glances come with a blink.
  const old = gaze;
  if (mouse && t - mouse[2] < 3) gaze = [mouse[0], mouse[1]];
  else if (t > gazeAt) { gazeAt = t + 1.1 + Math.random() * 2.8; gaze = [Math.random() * 2 - 1, Math.random() * 1.5 - .6]; if (Math.hypot(gaze[0] - old[0], gaze[1] - old[1]) > 1 && blinkT > .6) blinkT = 0; }
  const lx = pop('lx', gaze[0], 300, 27), ly = pop('ly', gaze[1], 300, 27);
  if (t > blinkAt) { blinkT = 0; blinkAt = t + 1.8 + Math.random() * 4.5; if (Math.random() < .2) blinkAt = t + .32; }
  blinkT += dt;
  const shutBy = blinkT < .07 ? blinkT / .07 : blinkT < .11 ? 1 : Math.max(0, 1 - (blinkT - .11) / .17) ** 1.6; // snaps shut, eases open

  // Body: springs chase the beat (or a slow drift), and the loose top edge trails behind
  const half = playing ? (Math.floor(beat) % 2 ? 1 : -1) : 0, ph = playing ? beat % 1 : 0;
  P.yaw = pop('yaw', slow * (gaze[0] * .75 + .3 * Math.sin(br * .31)), 26, 8);
  P.lean = pop('lean', slow * (playing ? half * 17 : 15 * Math.sin(br * .63) + 5 * Math.sin(br * 1.37)), playing ? 60 : 30, 7.5);
  P.tip = pop('tip', big.lean.v * -.16, 90, 6);
  P.sq = pop('sq', slow * ((playing ? (ph < .28 ? .55 : -.3) : 0) + (lit('kick') ? .7 : 0) - (antic > t ? .25 : 0) + (target[2] > 150 ? -.35 : 0)), 230, 14);
  P.puff = Math.sin(br * 1.15) + jaw * .5; P.nod = f[5] + ly * .5; P.cw = cur[0];
  P.cheek = clamp(cur[3] / 46, -.8, 1.5); P.pull = clamp((cur[0] - 200) / 110, -1, 1.2);
  bag.style.transform = slow ? `translate(${(Math.sin(t * .37) * 10 * k).toFixed(2)}px,${(Math.sin(t * .71) * 14 * k).toFixed(2)}px) rotate(${(Math.sin(t * .43) * 1.1).toFixed(3)}deg)` : '';

  for (const d of drums) { const big1 = d.id === 'kick' || d.id === 'snare', b = pop(d.id, lit(d.id) ? (big1 ? .28 : .7) : 0, 480, 14); put(d.g, d.x, d.y, 1 + b + (big1 ? P.cheek * .05 : 0), 1 + b * .7 - (big1 ? P.cheek * .04 : 0), 0, big1 ? 3 : 0); }

  for (const e of eyes) {
    const v = S[e.id], b = pop(e.id, lit(e.id) ? .1 : 0), wink = press[e.id + 'Blink'] > t ? 1 : 0, c = Math.max(wink, shutBy), up = Math.min(1, mix(clamp(f[0] - ly * -.05, 0, 1), 1, c)), lo = f[1] + c * .06, near = 1 + P.yaw * e.side * .035;
    put(e.g, e.x, e.y, (1 + b + f[4] + c * .035) * near, 1 - b * .6 + f[4] * 1.3 - c * .05, 0, 7);
    const px = lx * 44 - e.side * 5, py = ly * 46 + 4, sp = Math.min(.14, Math.abs(big.lx.v) * .012), rx = 60 * (1 + sp - f[4] * 1.2), ry = 78 * (1 - sp - f[4] * 1.2), a = (-135 + v * 270 - 90) * Math.PI / 180, s = .36;
    D(e.pupil, `M${px} ${py}L${px + rx * Math.cos(a + s)} ${py + ry * Math.sin(a + s)}A${rx} ${ry} 0 1 1 ${px + rx * Math.cos(a - s)} ${py + ry * Math.sin(a - s)}Z`);
    e.ticks.forEach((l, i) => l.classList.toggle('lit', i / 10 <= v + .01)); e.g.classList.toggle('on', !!lit(e.id));
    const y = -EY - 8 + up * (EY * 2 + 4), tilt = (f[3] * 1.3 + 5) * e.side * (1 - c), y0 = y - tilt, y1 = y + tilt, bow = mix(-34, 40, up), curve = o => `${-EX - 6} ${y0 + o}Q0 ${y + bow + o} ${EX + 6} ${y1 + o}`;
    D(e.lid, `M${curve(0)}V${-EY - 60}H${-EX - 6}Z`); D(e.edge, 'M' + curve(0)); D(e.under, `M${curve(0)}L${EX + 6} ${y1 - 16}Q${EX * .2} ${y + bow - 30} ${-EX - 6} ${y0 - 4}Z`);
    D(e.cast, `M${curve(0)}V${y1 + 20}Q0 ${y + bow + 34} ${-EX - 6} ${y0 + 20}Z`);
    D(e.fold, brush(q => { const x = (q * 2 - 1) * .7; return [x * EX, y + tilt * x - 38 + bow * .5 * (1 - x * x)]; }, q => .4 + 2.8 * Math.sin(q * Math.PI)));
    const w = EY + 10 - lo * EY * 1.5; D(e.low, `M${-EX - 8} ${w + 14}Q0 ${w - 34} ${EX + 8} ${w + 14}V${EY + 60}H${-EX - 8}Z`);
    D(e.sag, brush(q => { const x = (q * 2 - 1) * EX * .78; return [x, EY * .98 + 30 - (x / 100) ** 2 * 38 - lo * 26]; }, q => .5 + 4 * Math.sin(q * Math.PI)));
  }
  const posO = pop('octPos', S.oct), posV = pop('voicePos', S.voice / 1.5 - 1);
  brows.forEach((b, i) => {
    const p = b.id === 'oct' ? posO : posV, lift = f[2] * 9 + p * 11 - shutBy * 9 + (i ? 3 : 0) * Math.sin(t * .8), arc = 26 + f[2] * 10 + p * 6, m = -b.side;
    put(b.g, b.x, 116 - lift, 1 + (lift > 0 ? 0 : .04), 1, f[3] * .75 * b.side - p * 6 * b.side, 6);
    const at = q => { const x = q * 2 - 1; return [m * x * 98, 16 - arc * (1 - (x - .22) ** 2) - x * 9]; }; // q=1 is the end by the nose
    const d = brush(at, q => 1.5 + 14.5 * Math.sin(q ** 1.25 * Math.PI * .9) , 20); D(b.hair, d); D(b.cast, d);
  });

  // The nose is heavy: it drags behind the paper and jiggles to a stop
  const n = pop('nose', lit('nose') ? .22 : 0), pull = press.nosePull || [0, 0], [bx, by] = bend(500, 455), tx = bx + pull[0] + P.yaw * 26, ty = by + pull[1] - clamp(cur[1] * .12, 0, 14) + ly * 5;
  const nx = pop('nx', tx, 240, 13), ny = pop('ny', ty, 240, 13), vx = big.nx.v * .00035, vy = big.ny.v * .00035;
  nose.setAttribute('transform', `translate(${nx.toFixed(2)} ${ny.toFixed(2)}) rotate(${((nx - bx) * .12).toFixed(2)}) scale(${clamp(1 + n + Math.abs(vx) - Math.abs(vy) + Math.abs(pull[0]) * .002, .7, 1.5).toFixed(3)} ${clamp(1 - n * .5 + Math.abs(vy) - Math.abs(vx) + Math.abs(pull[1]) * .002, .7, 1.5).toFixed(3)})`);

  // Mouth
  put(mouth, 500, 622, 1 + jaw * .02, 1, 0, 9);
  const w = Math.max(30, cur[0]), up = [], lo = [], N = 32;
  for (let i = 0; i <= N; i++) { const x = -w * Math.cos(i / N * Math.PI); up.push([x, M(0, x)]); lo.push([x, M(1, x)]); }
  const line = (pts, off = () => 0, start = 'M') => pts.map(([x, y], i) => `${i ? 'L' : start}${x.toFixed(1)} ${(y + off(x / w)).toFixed(1)}`).join(''), back = (pts, off) => line([...pts].reverse(), off, 'L'), arcW = u => Math.sqrt(Math.max(0, 1 - u * u));
  const hole = line(up) + back(lo) + 'Z', opened = clamp((cur[1] + cur[2]) / 60, 0, 1);
  D($('cmp'), hole); D(lip, line(up, u => -4 - 6.5 * arcW(u) + 1.5 * arcW(u * .7)) + back(lo, u => 3 + mix(5, 8, opened) * arcW(u)) + 'Z' + hole);
  D(upShade, line(up, () => -12) + back(up, u => 12 + 22 * arcW(u)) + 'Z'); D(loShade, line(lo, u => -14 * arcW(u)) + back(lo, () => 12) + 'Z');
  inner.setAttribute('opacity', clamp((cur[1] + cur[2] + bump - 8) / 12, 0, 1));
  const mid = lo.filter(([x]) => Math.abs(x) < w * .62), fade = u => Math.max(0, 1 - (u / .62) ** 2);
  D(underLip, line(mid, () => 8) + back(mid, u => 8 + 24 * fade(u)) + 'Z');
  const crease = 1 + clamp(cur[3] / 50, 0, 1); D(dimples, [-1, 1].map(s => { const y = M(0, s * w); return brush(q => [s * (w + 4 + 13 * Math.sin(q * Math.PI)), y - 24 * crease + 44 * crease * q], q => .5 + 4.6 * Math.sin(q * Math.PI)); }).join(''));
  const j = jawDrop(); lower.setAttribute('transform', `translate(0 ${j.toFixed(1)})`);
  uvula.setAttribute('transform', `translate(${(P.yaw * -8).toFixed(1)} ${(-34 + jaw * 10).toFixed(1)}) rotate(${(pop('uv', big.lean.v * .1, 120, 5)).toFixed(2)})`);
  const tg = pop('tongue', lit('tongue') ? .16 : 0) + clamp(vel[2] * -.0004, -.2, .2), curl = Math.sin(t * 1.7) * 9 + P.yaw * 12, wag = pop('wag', curl, 60, 6), top = -78 - 10 * Math.sin(t * 1.1);
  tongue.setAttribute('transform', `translate(${(P.yaw * -5).toFixed(1)} ${(j + 24).toFixed(1)}) scale(1 ${(1 + tg).toFixed(3)})`);
  D(tBody, `M-205 70C-205 -20 ${-140 + wag} ${top + 4} ${-52 + wag} ${top}Q${-14 + wag} ${top + 1} ${wag} ${top + 13}Q${14 + wag} ${top + 1} ${52 + wag} ${top}C${140 + wag} ${top + 4} 205 -20 205 70Z`);
  D(tDark, `M${70 + wag} ${top + 6}C${128 + wag} ${top + 10} 196 -20 200 70L120 70C128 10 ${110 + wag} ${top + 40} ${70 + wag} ${top + 6}Z`);
  D(tLine, brush(q => [wag * (1 - q) + Math.sin(q * 3) * 3, top + 18 + q * 88], q => .8 + 3.6 * Math.sin((.15 + q * .85) * Math.PI)));
  for (const id in teeth) {
    const o = teeth[id], on = lit(id), d = pop(id, on ? 1 : 0, 520, 20);
    o.g.setAttribute('transform', `translate(0 ${(d * (o.up ? 9 : -9)).toFixed(1)})`);
    if (o.on !== on) { o.on = on; o.shape.setAttribute('fill', on ? '#e0b04a' : o.dark ? '#2b2320' : CREAM); }
  }
  put(chin, 500, 853, 1, 1, 0, 5); chinDot.setAttribute('ry', S.long ? 16 : 6); chinLine.setAttribute('opacity', S.long ? 1 : .5);

  // What casts a shadow on the paper, in the bag's own flat coordinates
  const y0 = P.yaw * 7, set = (i, ...v) => { shade[i] = v; };
  eyes.forEach((e, i) => { set(i, e.x + 17 + y0, e.y + 17, EX + 9, EY + 9); });
  set(2, 518 + P.yaw * 24 + pull[0], 474 + pull[1], 80, 66); set(3, 162, 521, 57, 53); set(4, 862, 521, 57, 53);
  drawPaper();
}

/* ---------- sky ---------- */
// Each cloud is a heap of round puffs, lit from the upper left like a solid thing, then thinned out so sky shows through.
function puff(w, h) {
  const z = new Float32Array(w * h), base = h * .74, n = 7, balls = [];
  for (let i = 0; i < n; i++) { const u = (i + .5) / n, r = h * (.13 + .2 * Math.sin(u * Math.PI) ** 1.2 * (.65 + rand() * .55)), x = w * (.13 + .74 * u); balls.push([x, base - r * .72, r]); for (let j = 0; j < 12; j++) { const a = Math.PI * (1.02 + rand() * .96), d = r * (.3 + rand() * .72); balls.push([x + Math.cos(a) * d * 1.2, base - r * .72 + Math.sin(a) * d, r * (.2 + rand() * .42)]); } }
  for (let i = 0; i < 16; i++) balls.push([w * (.1 + .8 * rand()), base - h * .02, h * (.05 + rand() * .06)]);
  for (const [cx, cy, r] of balls) for (let y = Math.max(0, cy - r | 0); y < Math.min(h, cy + r); y++) for (let x = Math.max(0, cx - r | 0); x < Math.min(w, cx + r); x++) {
    const q = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); if (q > 0) { const v = Math.sqrt(q) * r + r * .25, i = y * w + x; if (v > z[i]) z[i] = v; }
  }
  const soft = (a, r) => { const o = new Float32Array(a.length); for (const [step, len, lines, jump] of [[1, w, h, w], [w, h, w, 1]]) { for (let l = 0; l < lines; l++) { let s = 0; const at = i => a[l * jump + clamp(i, 0, len - 1) * step]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < len; i++) { o[l * jump + i * step] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } } a = o.slice(); } return a; };
  const fine = soft(z, 3), wide = soft(z, 15), id = new ImageData(w, h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, dx = (fine[i + 1] - fine[i - 1]) * .2 + (wide[i + 1] - wide[i - 1]) * .72, dy = (fine[i + w] - fine[i - w]) * .2 + (wide[i + w] - wide[i - w]) * .72, l = Math.hypot(dx, dy, 1);
    let lit = clamp((.5 * dx + .68 * dy + .55) / l * .75 + .38, 0, 1); lit *= 1 - .5 * clamp((y / h - .5) / .26, 0, 1); // flat grey bellies
    const a = clamp(fine[i] / (h * .05), 0, 1), k = i * 4, wisp = .5 + .5 * Math.sin(x * .021 + Math.sin(y * .03) * 2.2);
    id.data[k] = mix(128, 255, lit); id.data[k + 1] = mix(147, 253, lit); id.data[k + 2] = mix(180, 249, lit); id.data[k + 3] = 255 * a * a * (3 - 2 * a) * (1 - .55 * clamp((y / h - .62) / .16, 0, 1) * wisp);
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'cloud'; c.getContext('2d').putImageData(id, 0, 0); return c;
}
// box, width in vw, top %, seconds to cross, opacity, where along the way it starts
const FLOCK = [['clouds', 19, 8, 330, .7, .1], ['clouds', 16, 44, 360, .62, .93], ['clouds', 22, 66, 300, .7, .55], ['clouds', 40, -7, 210, .86, .84], ['clouds', 44, 50, 185, .88, .22], ['clouds', 34, 22, 230, .84, .52], ['clouds', 50, 74, 165, .9, .88], ['clouds', 30, 30, 250, .8, .17], ['mist', 56, 93, 130, .6, .5]];
(function hatch(i) { // painted one at a time so the page is never held up
  if (i >= FLOCK.length) return;
  const [box, vw, top, secs, alpha, at] = FLOCK[i], c = puff(640, 330);
  Object.assign(c.style, { width: `max(${vw}vw,${vw * 8}px)`, top: top + '%', opacity: 0, animationDuration: secs + 's', animationDelay: -secs * at + 's' }); $(box).appendChild(c);
  requestAnimationFrame(() => { c.style.opacity = alpha; setTimeout(hatch, 30, i + 1); });
})(0);
function drawSky(t) { // stays blue overhead, while a faint tint wanders round the whole spectrum near the horizon
  const h = 207 + 13 * Math.sin(t / 41), tint = 200 + t * .8;
  $('sky').style.background = `linear-gradient(180deg,hsl(${h + 5} 56% 57%),hsl(${h} 58% 69%) 45%,hsl(${h - 6} 52% 81%) 74%,hsl(${tint} 46% 88%))`;
}
