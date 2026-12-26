// いすは、木は道筋に沿って太さが変わる「削り出し」、編みは帯や紐を1本ずつ、布と革は soft.js の詰め物で作る。
// 座面の質感が布か木かで、同じ形でも詰め物と削った板を作り分ける（木目のクッションや布の板を防ぐ）
import * as THREE from 'three';
import { G, box, cushion, lathe, cyl, sphere, tube, rod, sweep, sheet, round2, rrect, spline, lerp, clamp, smooth, rad, TAU, def, num, opt, legs, LEG, pick, bar, bend, gr, isWood, solid } from './base.js';
import { foldAt, pad, renorm, skin, starFolds, warp, wob } from '../soft.js';

const { abs, sin, cos, min, max, sqrt, hypot, PI, exp, ceil, floor, round, sign } = Math;
const throwPillow = (s, t, seed) => cushion(s, t, s, { r: t * 0.36, puff: t * 0.55, bottom: t * 0.55, side: -0.018, pinch: 0.75, nx: 14, nz: 14, seed, wrinkle: 0.004 });

// ---- 質感の見分け ----
const kOf = (b, s) => b.look?.[s]?.k, soft = (b, s) => ['linen', 'boucle', 'velvet', 'leather', 'knit', 'sherpa', 'corduroy', 'tweed', 'pile', 'shag', 'carpet', 'paper'].includes(kOf(b, s)), hide = (b, s) => kOf(b, s) === 'leather';
const LR = (f) => { f(-1); f(1); }, four = (f) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, c]) => f(a, c));
const mir = (P) => P.concat(P.slice(0, -1).reverse().map((p) => [-p[0], ...p.slice(1)])); // 左端→中央の点から左右対称の道筋を作る
const V = (p) => new THREE.Vector3(...p), swap = (g) => { for (let k = 0; k < g.u.length; k += 2) { const t = g.u[k]; g.u[k] = g.u[k + 1]; g.u[k + 1] = t; } return g; };
const cr3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const pw = (x, e) => sign(x) * abs(x) ** e;

// ---- 木 ----
// 道筋の点 [x,y,z,縦の半径,横の半径,ねじり]。太さが変わる1本の木。e:断面の角ばり(2=丸 4=角) floor:底を床で平らに切る
function limb(P, o = {}) {
  const C = !!o.closed, m = o.m ?? 12, Q = o.raw ? P : spline(P, o.n ?? 14, C), N = Q.length, ex = 2 / (o.e ?? 2.2), g = new G(), du = o.du ?? 0, dv = o.dv ?? 0, sl = o.sl ?? 0.8;
  let S = Q.map((p, k) => [p, unit(sub(Q[C ? (k + 1) % N : min(k + 1, N - 1)], Q[C ? (k - 1 + N) % N : max(k - 1, 0)])), p[3], p[4] ?? p[3], p[5] || 0]);
  if (C) S.push(S[0]); else { const cap = (e) => { const [p, t, A, B, w] = S[e ? N - 1 : 0], r = min(o.cap ?? 0.003, A * 0.96, B * 0.96, hypot(...sub(p, Q[e ? N - 2 : 1])) * 0.7), K = r > 0.007 ? 5 : 2, out = []; for (let q = 0; q <= K; q++) { const f = (q / K) * PI / 2, i = r * (1 - sin(f)), a = r * (1 - cos(f)) * (e ? -1 : 1); out.push([[p[0] + t[0] * a, p[1] + t[1] * a, p[2] + t[2] * a], t, A - i, B - i, w]); } return e ? out.reverse() : out; }; S = [...cap(0), ...S.slice(1, -1), ...cap(1)]; }
  let len = 0; const w = m + 1; S.forEach(([p, t, A, B, tw], k) => { if (k) len += hypot(...sub(p, S[k - 1][0])); const U0 = typeof o.up === 'function' ? o.up(p, t) : o.up || [0, 1, 0], d = dot(U0, t); let n = unit([U0[0] - t[0] * d, U0[1] - t[1] * d, U0[2] - t[2] * d]), c = cr3(t, n); if (tw) { const a = cos(tw), s = sin(tw), n2 = n.map((x, i) => x * a + c[i] * s); c = c.map((x, i) => x * a - n[i] * s); n = n2; }
    for (let j = 0; j <= m; j++) { const a = (j / m) * TAU + PI, x = pw(abs(cos(a)) < 1e-9 ? 0 : cos(a), ex) * A, y = pw(abs(sin(a)) < 1e-9 ? 0 : sin(a), ex) * B; g.v(p[0] + n[0] * x + c[0] * y, p[1] + n[1] * x + c[1] * y, p[2] + n[2] * x + c[2] * y, 0, 1, 0, len + du, y + sl * x + dv); } });
  for (let k = 0; k < S.length - 1; k++) for (let j = 0; j < m; j++) { const a = k * w + j; g.q(a, a + 1, a + w + 1, a + w); }
  if (!C) for (const e of [0, S.length - 1]) { const p = S[e][0], c = g.v(p[0], p[1], p[2], 0, 1, 0, du, dv), a = e * w; for (let j = 0; j < m; j++) e ? g.tri(c, a + j, a + j + 1) : g.tri(c, a + j + 1, a + j); }
  if (o.floor) for (let k = 1; k < g.p.length; k += 3) if (g.p[k] < 0) g.p[k] = 0;
  return renorm(g, 4e-5);
}
const wd = (b, s, P, o = {}) => { const R = gr(b); b.add(s, limb(P, { du: R() * 4, dv: R() * 4, sl: R.r(0.5, 1), ...o })); };
// ろくろで挽いた棒。pr:[位置0..1,半径]
const turned = (b, s, A, B, pr, o = {}) => { const L = hypot(...sub(B, A)), q = o.hard ? pr : spline(pr, o.n ?? 12), g = lathe([[0, 0], ...q.map(([t, r]) => [r, t * L]), [0, L]], o.seg ?? 14, { crease: 48 }); solid(g, 1, gr(b)); g.look(V(A), V(B)); if (o.floor) for (let k = 1; k < g.p.length; k += 3) if (g.p[k] < 0) g.p[k] = 0; b.add(s, g); };
const stud = (p, d, r = 0.0045, h = 0.0016, seg = 12) => rod(p, [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h], r, r * 0.84, seg);
// 座板を貫いた脚の先。木口の丸と、割り込んだくさび
const tenon = (b, s, x, y, z, r = 0.0105, a = 0) => { const g = cyl(r, r, 0.0016, 0.0005, 18); solid(g, 0, gr(b), { s: 4 }); b.add(s, g.t(x, y - 0.0006, z), box(r * 1.8, 0.0018, 0.0016, 0.0003, { seg: 1 }).ry(a).t(x, y + 0.0002, z)); };
// 輪郭 out(角度)→[x,z] を、裏の中心→縁→上の中心まで1枚の皮で包む。rows:[縮み, 縁からの寄せ, 高さ, 彫りの効き]
function carved(out, rows, top, o = {}) {
  const sg = o.seg ?? 48, w = sg + 1, g = new G(), du = o.du ?? 0, dv = o.dv ?? 0, pts = Array.from({ length: w }, (_, j) => { const p = out(((j % sg) / sg) * TAU); return [p[0], p[1], hypot(p[0], p[1])]; });
  for (const [s, ins, y, k = 0] of rows) for (const [px, pz, l] of pts) { const q = (s * (l - ins)) / l, x = px * q, z = pz * q, Y = y + (k ? k * top(x, z) : 0); g.v(x, Y, z, 0, 1, 0, z + du, x + 0.7 * Y + dv); }
  for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < sg; j++) { const a = r * w + j; g.q(a, a + w, a + w + 1, a + 1); } return renorm(g, 4e-5);
}
const oval = (w, d, e = 2.6, kb = 1) => (a) => { const x = pw(abs(cos(a)) < 1e-9 ? 0 : cos(a), 2 / e) * w / 2, z = pw(abs(sin(a)) < 1e-9 ? 0 : sin(a), 2 / e) * d / 2; return [x * lerp(kb, 1, clamp(z / d + 0.5)), z]; };
const plate = (b, out, th, top, o = {}) => { const R = gr(b), u = o.under ?? 0.03, v = o.lip ?? 0.012; return carved(out, [[0, 0, -th], [1, u, -th], [1, u * 0.86, -th + 0.0012], [1, 0.0025, -v - 0.003], [1, 0.0003, -v + 0.001], [1, 0, -v + 0.004], [1, 0.0012, -0.0022, 0.6], [1, 0.005, 0, 1], [1, 0.013, 0, 1], [0.86, 0, 0, 1], [0.7, 0, 0, 1], [0.52, 0, 0, 1], [0.34, 0, 0, 1], [0.17, 0, 0, 1], [0, 0, 0, 1]], top, { seg: o.seg ?? 56, du: R() * 4, dv: R() * 4 }); };
// 尻の形のくぼみ。前の中央だけ少し残して腿の間を高くする
const dish = (A, W, D, cz = -0.03) => (x, z) => { const q = (x / (W * 0.4)) ** 2 + ((z - cz) / (D * 0.36)) ** 2; return -A * exp(-q * 0.9) + A * 0.42 * exp(-((x / 0.035) ** 2) - ((z - D * 0.4) / 0.09) ** 2) - A * 0.3 * smooth(D * 0.34, D * 0.5, z) * (1 - exp(-((x / 0.08) ** 2))); };

// ---- 座面 ----
// w:前の幅 k:後ろの絞り y:上面の高さ。布と革は縫い目つきの詰め物＋下の板、木や塗装はくぼませた板
function seatOn(b, s, w, d, y, o = {}) {
  const k = o.k ?? 0.9, z0 = o.z ?? 0, f = (x, Y, z) => [x * lerp(k, 1, clamp(z / d + 0.5)), Y + (o.bow ? o.bow(x, z) : 0), z], base = o.base || 'frame';
  if (soft(b, s)) { const th = o.th ?? 0.046; pad(w, th, d, { rc: o.rc ?? 0.05, roll: 0.016, dome: 0.014, bulge: 0.005, cell: 0.0165, pipe: 1, stitch: hide(b, s) ? 0.011 : 0, pr: hide(b, s) ? 0.0019 : 0.0034, sit: [[0, -0.02, 0.005, 0.15]], seed: 3, ...o.pad }).do((g) => bend(g, f).t(0, y - th / 2 - 0.006, z0)).to(b, s); if (o.under !== 0) b.add(base, plate(b, (a) => { const p = oval(w - 0.03, d - 0.03, 5, k)(a); return p; }, 0.014, () => 0, { under: 0.004, lip: 0.005, seg: 40 }).t(0, y - th - 0.004, z0)); }
  else b.add(s, plate(b, oval(w, d, o.e ?? 4.2, k), o.wth ?? 0.03, dish(o.dip ?? 0.011, w, d), { under: o.cut ?? 0.03 }).map((x, Y, z) => [x, Y + (o.bow ? o.bow(x, z) : 0), z]).t(0, y - 0.002, z0));
}
const surf = (f, sg = 1) => (s, t) => { const p = f(s, t), e = 1e-3, a = f(s + e, t), c = f(s, t + e), n = unit(cr3(sub(a, p), sub(c, p))); return [p, sg < 0 ? n.map((x) => -x) : n]; };
const PW = 1 / 60;
// 籐の透かし。質感の絵柄と同じ目(1/60m)で、縦2・横2・斜め2方向の帯を1本ずつ張る。すき間は本当に抜けて影も落ちる
function webbing(poly, at, step = 0.034) {
  const g = new G(), hw = 0.00096, xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), x0 = min(...xs), x1 = max(...xs), y0 = min(...ys), y1 = max(...ys);
  const line = (px, py, dx, dy, h) => { let t0 = -1e9, t1 = 1e9; for (let k = 0; k < poly.length; k++) { const a = poly[k], c = poly[(k + 1) % poly.length], nx = a[1] - c[1], ny = c[0] - a[0], N = (a[0] - px) * nx + (a[1] - py) * ny, D = dx * nx + dy * ny; if (abs(D) < 1e-12) { if (N > 0) return; continue; } if (D > 0) t0 = max(t0, N / D); else t1 = min(t1, N / D); } if (t1 - t0 < 0.003) return;
    const n = max(1, ceil((t1 - t0) / step)), b0 = g.p.length / 3; let sg = 1; for (let i = 0; i <= n; i++) { const t = lerp(t0, t1, i / n), L = [px + dx * t + dy * hw, py + dy * t - dx * hw], R = [px + dx * t - dy * hw, py + dy * t + dx * hw], [a, na] = at(...L), [c, nc] = at(...R), s = unit(sub(c, a)); if (!i) { const q = at(px + dx * (t + 0.002), py + dy * (t + 0.002))[0]; sg = dot(cr3(s, sub(q, at(px + dx * t, py + dy * t)[0])), na) > 0 ? 1 : -1; }
      for (const e of [1, -1]) for (const [p, m, q, z] of [[a, na, L, -0.5], [c, nc, R, 0.5]]) { const v = unit([m[0] * e + s[0] * z, m[1] * e + s[1] * z, m[2] * e + s[2] * z]), o = h + e * 0.00022; g.v(p[0] + m[0] * o, p[1] + m[1] * o, p[2] + m[2] * o, v[0], v[1], v[2], q[0], q[1]); } }
    for (let i = 0; i < n; i++) { const a = b0 + i * 4; if (sg > 0) { g.q(a, a + 1, a + 5, a + 4); g.q(a + 2, a + 6, a + 7, a + 3); } else { g.q(a, a + 4, a + 5, a + 1); g.q(a + 2, a + 3, a + 7, a + 6); } } };
  for (let k = floor(x0 / PW) - 1; k <= x1 / PW; k++) for (const e of [-0.085, 0.085]) line((k + 0.5 + e) * PW, 0, 0, 1, -0.0004);
  for (let k = floor(y0 / PW) - 1; k <= y1 / PW; k++) for (const e of [-0.085, 0.085]) line(0, (k + 0.5 + e) * PW, 1, 0, 0);
  const q = Math.SQRT1_2; for (let k = floor((x0 - y1) / PW); k <= (x1 - y0) / PW; k++) line(k * PW, 0, q, q, 0.0004); for (let k = floor((x0 + y0) / PW); k <= (x1 + y1) / PW; k++) line(k * PW, 0, -q, q, 0.0008);
  return g;
}
// 輪郭いっぱいの薄い張り板。籐の透かし以外の質感（布の帯・木・編み）を選んだとき用
function panel(poly, at, th = 0.005) { const g = new G(), m = poly.length, K = [0, 0.3, 0.55, 0.78, 0.93, 1], c = [0, 1].map((k) => poly.reduce((a, p) => a + p[k], 0) / m), w = m + 1; for (const e of [1, -1]) { const b0 = g.p.length / 3; for (const r of K) for (let j = 0; j <= m; j++) { const p = poly[j % m], s = lerp(c[0], p[0], r), t = lerp(c[1], p[1], r), [q, n] = at(s, t), h = e * th * 0.5; g.v(q[0] + n[0] * h, q[1] + n[1] * h, q[2] + n[2] * h, n[0] * e, n[1] * e, n[2] * e, s, t); } const o = at(c[0], c[1]), sg = dot(cr3(sub(at(c[0] + 0.01, c[1])[0], o[0]), sub(at(c[0], c[1] + 0.01)[0], o[0])), o[1]) * e; for (let r = 0; r < K.length - 1; r++) for (let j = 0; j < m; j++) { const a = b0 + r * w + j; sg > 0 ? g.q(a, a + w, a + w + 1, a + 1) : g.q(a, a + 1, a + w + 1, a + w); } } return g; }
const ccw = (P) => { let a = 0; P.forEach((p, k) => { const q = P[(k + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a < 0 ? P.slice().reverse() : P; };
// 枠のある編み張り。at:面の位置と向き、w×h:内のり、rim:[枠の幅,厚み]
function caned(b, w, h, r, at, rim = [0.03, 0.02]) {
  const P = ccw(rrect(w, h, r, 6)), O = rrect(w + rim[0], h + rim[0], r + rim[0] / 2, 7), pts = []; O.forEach((p, k) => { const q = O[(k + 1) % O.length], L = hypot(q[0] - p[0], q[1] - p[1]), n = max(1, floor(L / 0.05)); for (let j = 0; j < n; j++) pts.push(at(lerp(p[0], q[0], j / n), lerp(p[1], q[1], j / n))); });
  b.add('frame', sweep(pts.map((q) => q[0]), rrect(rim[1], rim[0], min(rim[1] * 0.36, 0.008), 4), { closed: true, up: pts[0][1] }).uv(gr(b)() * 3, gr(b)() * 3)); weaveIn(b, P, at);
  const inn = P.map((p) => at(p[0] * 1.004, p[1] * 1.004)); b.add('weave', tube(inn.map(([p, n]) => [p[0] + n[0] * 0.0012, p[1] + n[1] * 0.0012, p[2] + n[2] * 0.0012]), 0.0021, 6, { closed: true }));
}
const weaveIn = (b, P, at) => b.add('weave', kOf(b, 'weave') === 'cane' ? webbing(P, at) : panel(P, at));
// 紐を四方の貫に巻いて中央へ寄せる編み座。対角線で向きが切り替わる。上面 y=0、中心が原点
function cords(b, s, w, d, o = {}) {
  const g = new G(), R = gr(b), p = o.p ?? 0.0046, rr = o.rr ?? 0.0125, nk = o.notch ?? 0.021, cn = kOf(b, s) === 'cane', c = p * 0.52, sag = o.sag ?? 0.007, dl = (w - d) / 2; const SG = (x, z) => -sag * (1 - (x / (w / 2)) ** 2) * (1 - (z / (d / 2)) ** 2);
  const run = (lat, H, end, xf, flip) => { const j = R.r(-0.00035, 0.00035), v0 = R() * 2, S = [[H - 0.03, -2 * rr, 0, -1]]; for (let k = 0; k <= 5; k++) { const a = lerp(-PI / 2, PI / 2, k / 5); S.push([H + cos(a) * rr, -rr + sin(a) * rr, cos(a), sin(a)]); } if (H - end > 0.03) S.push([lerp(H, end, 0.5), 0, 0, 1]); if (H - end > 0.008) S.push([end + 0.005, -0.0004, 0, 1]); S.push([end - 0.001, -0.0042, -0.5, 0.86]); let cu = 0; const b0 = g.p.length / 3;
    S.forEach(([r, y, nr, ny], k) => { if (k) cu += hypot(r - S[k - 1][0], y - S[k - 1][1]); for (const e of [-1, 0, 1]) { const P = xf(lat + e * c, r + (e ? 0 : nr * c), y + (e ? 0 : ny * c) + j), n = xf(e * 0.72, nr * (e ? 0.7 : 1), ny * (e ? 0.7 : 1)); g.v(P[0], P[1] + (ny > 0.9 ? SG(P[0], P[2]) : 0), P[2], n[0], n[1], n[2], cn ? 0.585 * PW + e * 0.0009 : cu + v0, cn ? cu + v0 : e * c * 1.2 + v0); } });
    for (let k = 0; k < S.length - 1; k++) for (const e of [0, 1]) { const a = b0 + k * 3 + e; flip ? g.q(a, a + 3, a + 4, a + 1) : g.q(a, a + 1, a + 4, a + 3); } };
  const nx = round((w / 2 - nk) / p), nz = round((d / 2 - nk) / p), px = (w / 2 - nk) / nx, pz = (d / 2 - nk) / nz; for (let k = -nx; k <= nx; k++) { const x = k * px, e = max(0, abs(x) - dl); run(x, d / 2, e, (l, r, y) => [l, y, r], 0); run(x, d / 2, e, (l, r, y) => [l, y, -r], 1); } for (let k = -nz; k <= nz; k++) { const z = k * pz, e = dl + abs(z); run(z, w / 2, e, (l, r, y) => [r, y, l], 1); run(z, w / 2, e, (l, r, y) => [-r, y, l], 0); }
  const q = g.p.length / 3; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.v(x * (w / 2 - 0.028), -2 * rr + 0.0025, z * (d / 2 - 0.028), 0, -1, 0, x * w, z * d); g.q(q, q + 1, q + 2, q + 3); return g; // 裏は紐の折り返しの内側だけを塞ぐ（全面に敷くと紐の裏と二重になる）
}
// 曲げた板に沿わせる薄い詰め物。fn は板の面、縁で厚みが0になる
const liner = (b, s, fn, nu, nv, h, o = {}) => { const a = o.in ?? 0.045, U = (t) => lerp(a, 1 - a, t), F = o.F || [], su = o.su ?? 0.42, sv = o.sv ?? 0.42, g = skin(nu, nv, (u, v) => fn(U(u), U(v)), { su, sv, D: (u, v) => { const p = abs(u * 2 - 1), q = abs(v * 2 - 1), e = (max(0, 1 - p ** 9) * max(0, 1 - q ** 11)) ** 0.5; return (o.off ?? 0.004) - 0.0008 + h * e * (1 + 0.25 * (1 - p * p) * (1 - q * q)) + e * (foldAt(F, (u - 0.5) * su, (v - 0.5) * sv) + (o.ch ? o.ch(u, v) : 0) + 0.0012 * wob(u * 2, v * 2, 1)); } }); b.add(s, g); const E = []; for (let i = 0; i < nu; i++) E.push(g.at(i, 0)); for (let j = 0; j < nv; j++) E.push(g.at(nu, j)); for (let i = nu; i > 0; i--) E.push(g.at(i, nv)); for (let j = nv; j > 0; j--) E.push(g.at(0, j)); b.add(s, tube(E.filter((_, k) => k % 2 === 0), 0.0032, 6, { closed: true })); };
// 角を丸めた四角の格子
const rcMap = (w, d, rc) => { const hx = w / 2 - rc, hz = d / 2 - rc; return (u, v) => { const x = (u - 0.5) * w, z = (v - 0.5) * d, a = max(abs(x) - hx, 0) / rc, c = max(abs(z) - hz, 0) / rc; return [a > 0 ? sign(x) * (hx + rc * a * sqrt(1 - (c * c) / 2)) : x, c > 0 ? sign(z) * (hz + rc * c * sqrt(1 - (a * a) / 2)) : z]; }; };
const round3 = (P, seg = 6) => { const out = []; P.forEach((p, k) => { const r = p[3] || 0; if (!r || !k || k === P.length - 1) { out.push([p[0], p[1], p[2]]); return; } const va = sub(P[k - 1], p), vb = sub(P[k + 1], p), la = hypot(...va), lb = hypot(...vb), an = Math.acos(clamp(dot(va, vb) / la / lb, -1, 1)), t = min(r / Math.tan(an / 2), la * 0.49, lb * 0.49); for (let s = 0; s <= seg; s++) { const q = s / seg, k0 = (1 - q) ** 2 * t / la, k1 = q * q * t / lb; out.push([0, 1, 2].map((j) => p[j] + va[j] * k0 + vb[j] * k1)); } }); return out; };
const metalLeg = (k) => (['hair', 'sled', 'pin', 'blade'].includes(k) ? 'metal' : 'frame');
const swell = (b, s, A, B, r, o = {}) => wd(b, s, [[...A, r * 0.72], [...A.map((x, k) => lerp(x, B[k], 0.3)), r], [...A.map((x, k) => lerp(x, B[k], 0.7)), r], [...B, r * 0.72]], { n: 8, m: 9, up: o.up || [0.02, 1, 0.03], ...o }); // 中ほどがふくらんだ貫

// ---- いす ----
const cat1 = (K, t) => { const n = K.length - 1, f = clamp(t) * n, k = min(floor(f), n - 1), q = f - k, a = K[max(k - 1, 0)], p = K[k], c = K[k + 1], e = K[min(k + 2, n)]; return p.map((_, i) => 0.5 * (2 * p[i] + (c[i] - a[i]) * q + (2 * a[i] - 5 * p[i] + 4 * c[i] - e[i]) * q * q + (3 * p[i] - a[i] - 3 * c[i] + e[i]) * q ** 3)); };
const CHAIR = {
  // 1枚の殻。側面の線に沿って幅と「ふちの立ち上がり」を変え、腰の所でいちばん深く包む
  shell(b, P) {
    const K = [[0.236, 0.412, 0.19, 0.012], [0.212, 0.443, 0.222, 0.026], [0.12, 0.448, 0.238, 0.042], [0.01, 0.439, 0.243, 0.056], [-0.09, 0.437, 0.242, 0.075], [-0.165, 0.458, 0.236, 0.098], [-0.208, 0.527, 0.226, 0.1], [-0.232, 0.622, 0.218, 0.078], [-0.256, 0.725, 0.208, 0.055], [-0.279, 0.815, 0.188, 0.034], [-0.29, 0.852, 0.17, 0.026]];
    // ふちを起こす向きは前後を広く均して求める（腰の曲がりがきつく、その場の向きだとふちが折れ重なる）
    const fn = (u, v) => { const s = (u - 0.5) * 2, q = cat1(K, v), a = cat1(K, v + 0.13), c = cat1(K, v - 0.13), tz = a[0] - c[0], ty = a[1] - c[1], l = hypot(tz, ty) || 1, e = v > 0.86 ? sqrt(max(0, 1 - ((v - 0.86) / 0.14) ** 2 * 0.62)) : v < 0.13 ? sqrt(1 - ((0.13 - v) / 0.13) ** 2 * 0.42) : 1, up = abs(s) ** 2.5 * q[3] * 0.86; return [s * q[2] * e, q[1] - (tz / l) * up, q[0] + (ty / l) * up]; };
    const sf = soft(b, 'seat'), g = sheet(fn, 30, 42, 0.0075, 0.46, 0.95); b.add(sf ? 'frame' : 'seat', isWood(b, sf ? 'frame' : 'seat') ? swap(g) : g);
    if (sf) liner(b, 'seat', fn, 34, 56, 0.015, { in: 0.035, su: 0.45, sv: 0.92, F: [[-0.19, 0.03, 1, 0.12, 0.13, 0.012, 0.0028, 0.6], [0.19, 0.045, -1, 0.1, 0.12, 0.013, 0.0026, -0.8], [-0.2, 0.09, 1, -0.05, 0.1, 0.01, 0.002, 0.4]].map((f) => { const l = hypot(f[2], f[3]); f[2] /= l; f[3] /= l; return f; }) });
    const s = metalLeg(P.legk), y1 = 0.426; legs(b, P.legk, 0.44, 0.42, y1, { slot: s, in: 0.075, splay: 0.072, r0: 0.0105, r1: 0.0165 });
    LR((e) => b.add('metal', box(0.03, 0.004, 0.3, 0.0015).t(e * 0.141, y1 + 0.002, 0))); b.add('metal', box(0.27, 0.004, 0.03, 0.0015).t(0, y1 + 0.001, 0.02)); // 受けは殻のすぐ下へ寄せ、横から見えるのは座金だけにする
    four((a, c) => { const z = c * 0.105, x = a * 0.134; let t = 0, bd = 9; for (let k = 0; k <= 50; k++) { const q = cat1(K, k * 0.01); if (abs(q[0] - z) < bd) { bd = abs(q[0] - z); t = k * 0.01; } } const y = fn(0.5 + x / cat1(K, t)[2] / 2, t)[1]; b.add('metal', cyl(0.0125, 0.0105, max(0.006, y - y1 - 0.004), 0.002, 18).t(x, y1 + 0.004, z)); });
  },
  // 挽いた脚と、細い背棒を差した座板。腰の高さで背棒がわずかにふくらむ
  spindle(b, P) {
    const h = 0.445, sf = soft(b, 'seat'), out = (a) => { const c = cos(a), s = sin(a); return [pw(c, 0.8) * 0.226 * lerp(0.86, 1, clamp(s * 0.5 + 0.5)), pw(s, 0.86) * (s > 0 ? 0.205 : 0.2)]; }; b.add(sf ? 'frame' : 'seat', plate(b, out, 0.04, dish(0.015, 0.42, 0.4, -0.035), { under: 0.055, lip: 0.011, seg: 64 }).t(0, h, 0));
    const T = P.legk === 'taper', s = metalLeg(P.legk), at = [[-0.142, -0.125], [0.142, -0.125], [0.15, 0.128], [-0.15, 0.128]], ft = at.map(([x, z]) => [x * 1.42, -0.004, z * (z < 0 ? 1.62 : 1.45)]);
    if (T) { at.forEach(([x, z], k) => { turned(b, s, ft[k], [x, h - 0.012, z], [[0, 0.0095], [0.06, 0.0115], [0.22, 0.0155], [0.4, 0.0192], [0.46, 0.0165], [0.5, 0.0188], [0.7, 0.0172], [0.9, 0.013], [1, 0.0115]], { floor: 1, seg: 16, n: 18 }); tenon(b, sf ? 'frame' : 'seat', x, h + dish(0.015, 0.42, 0.4, -0.035)(x, z), z, 0.0112, 0.2 * k); }); const L = (k, t) => at[k].map((x, i) => (i ? 0 : 0)).length && [lerp(ft[k][0], at[k][0], t), lerp(0, h, t), lerp(ft[k][2], at[k][1], t)], m = (A, B) => A.map((x, i) => (x + B[i]) / 2); const a = [L(0, 0.42), L(3, 0.42)], c = [L(1, 0.42), L(2, 0.42)]; swell(b, s, ...a, 0.0112); swell(b, s, ...c, 0.0112); swell(b, s, m(...a), m(...c), 0.0112); }
    else legs(b, P.legk, 0.4, 0.38, h - 0.036, { slot: s, in: 0.055, splay: 0.05 });
    const y = 0.835, top = (t) => [t * 0.212, y - 0.028 * t * t, -0.262 + 0.052 * t * t], bot = (t) => [t * 0.158, h - 0.006, -0.176 + 0.052 * t * t];
    wd(b, 'frame', [-1.15, -1.11, -1, -0.5, 0, 0.5, 1, 1.11, 1.15].map((t, k) => [...top(t).map((x, i) => x + [0, 0.012, 0][i]), [0.0105, 0.019, 0.0265, 0.034, 0.037][k > 4 ? 8 - k : k], [0.0055, 0.0072, 0.0084, 0.0095, 0.0098][k > 4 ? 8 - k : k]]), { n: 40, m: 16, e: 3, cap: 0.005, up: [0, 1, -0.17] });
    for (let k = -4; k <= 4; k++) { const t = k / 4, A = bot(t), B = top(t * 0.97), r = abs(k) === 4 ? 1.45 : 1; wd(b, 'frame', [0, 0.18, 0.36, 0.6, 0.82, 1].map((q, i) => [lerp(A[0], B[0], q), lerp(A[1], B[1] - 0.006, q), lerp(A[2], B[2], q) - 0.012 * sin(q * PI), r * [0.0052, 0.0066, 0.0077, 0.0064, 0.0052, 0.0046][i]]), { n: 10, m: 9, up: [0, 0, 1] }); }
    if (sf) { const w = 0.37; pad(w, 0.036, w, { rc: w * 0.48, roll: 0.015, dome: 0.012, pipe: 1, cell: 0.017, tuft: [[-0.07, 0.06, 0.007, 0.05], [0.07, 0.06, 0.007, 0.05], [-0.07, -0.07, 0.007, 0.05], [0.07, -0.07, 0.007, 0.05]], btn: 0.0065, seed: 5 }).do((g) => g.t(0, h + 0.012, 0.012)).to(b, 'seat'); }
  },
  // 曲げた管1本で浮かせ、曲げた木の枠に籐を張る
  cane(b, P) {
    const x = 0.213, h = 0.452, r = 0.0118, yt = 0.79, side = [[-x, 0.012, -0.1], [-x, 0.012, 0.205, 0.075], [-x, h - 0.022, 0.228, 0.062], [-x, h - 0.022, -0.2, 0.05], [-x, 0.7, -0.245, 0.2], [-x, yt, -0.2715]];
    LR((e) => b.add('metal', tube(round3(side.map((p) => [p[0] * -e, p[1], p[2], p[3]]), 8), r, 12, { up: [1, 0, 0] }), sphere(r, 12).t(e * x, yt, -0.2715))); // 床で後ろへ回って左右がつながる
    b.add('metal', tube(round3([[-x, 0.012, -0.1], [-x, 0.012, -0.236, 0.062], [x, 0.012, -0.236, 0.062], [x, 0.012, -0.1]], 9), r, 12)); 
    const st = surf((s, t) => [s, h - 0.0075 * max(0, 1 - (s / 0.19) ** 2) * max(0, 1 - (t / 0.18) ** 2) + 0.012 * smooth(0.05, 0.2, -t) * 0, 0.012 - t]); caned(b, 0.366, 0.35, 0.055, st, [0.034, 0.021]);
    const lean = rad(15), bk = surf((s, t) => [s, 0.728 + t * cos(lean), -0.243 + 0.42 * s * s - t * sin(lean) - 0.0045 * max(0, 1 - (s / 0.2) ** 2) * max(0, 1 - (t / 0.11) ** 2)]); caned(b, 0.384, 0.205, 0.052, bk, [0.032, 0.02]);
    LR((e) => { for (const z of [0.12, -0.13]) b.add('metal', stud([e * x, h + 0.0085, z], [0, 1, 0], 0.0052)); for (const t of [-0.05, 0.06]) { const q = bk(e * 0.208, t); b.add('metal', stud(q[0].map((v, i) => v + q[1][i] * 0.0092), q[1], 0.005)); } });
  },
  // 曲げ板。座と背を別の板にして、曲げた2本の支えにゴムの座金で留める
  ply(b, P) {
    const h = 0.442, sm = rcMap(0.45, 0.43, 0.075), bm = rcMap(0.42, 0.2, 0.075), sf = soft(b, 'seat'), wv = sf ? 'frame' : 'seat';
    const sfn = (u, v) => { const [x, z] = sm(u, 1 - v); return [x, h - 0.052 * smooth(0.1, 0.225, z) ** 1.5 + 0.026 * smooth(0.06, 0.215, -z) ** 1.4 + 0.02 * abs(x / 0.225) ** 2.4 - 0.004, z]; }, bfn = (u, v) => { const [x, t] = bm(u, v); return [x, 0.742 + t * 0.972, -0.252 - t * 0.2 + 0.07 * (x / 0.21) ** 2 + 0.9 * t * t]; };
    const gs = sheet(sfn, 26, 24, 0.0105, 0.45, 0.45), gb = sheet(bfn, 26, 14, 0.0098, 0.42, 0.2); b.add(wv, isWood(b, wv) ? swap(gs) : gs, gb); if (sf) { liner(b, 'seat', sfn, 28, 28, 0.017, { off: 0.0055, in: 0.03, su: 0.42, sv: 0.4, F: starFolds(gr(b), 0, 0.02, 0.1, 0.0012, 5) }); liner(b, 'seat', bfn, 28, 16, 0.014, { off: 0.0055, in: 0.04, su: 0.38, sv: 0.18 }); }
    LR((e) => { const x = e * 0.088; wd(b, 'frame', [[x, h - 0.03, 0.15, 0.02, 0.0062], [x, h - 0.03, 0.02, 0.0205, 0.0068], [x, h - 0.03, -0.1, 0.021, 0.0072], [x, h - 0.018, -0.17, 0.021, 0.0074], [x, h + 0.035, -0.218, 0.021, 0.0074], [x, 0.58, -0.244, 0.02, 0.0072], [x, 0.7, -0.262, 0.019, 0.0066], [x, 0.785, -0.279, 0.017, 0.0058]], { n: 44, m: 14, e: 4, up: [1, 0, 0], cap: 0.0045 }); for (const y of [0.695, 0.765]) { const t = (y - 0.742) / 0.972, z = -0.252 - t * 0.2 + 0.07 * (x / 0.21) ** 2 + 0.9 * t * t; b.add('metal', rod([x, y - 0.003, z - 0.016], [x, y, z - 0.004], 0.0125, 0.0125, 16)); if (!sf) b.add('metal', stud([x, y, z + 0.0046], [0, 0.2, 1], 0.0062, 0.002, 14)); } for (const z of [0.1, -0.08]) b.add('metal', cyl(0.013, 0.013, 0.02, 0.002, 14).t(x, h - 0.026, z)); });
    const s = metalLeg(P.legk); for (const z of [0.138, -0.138]) bar(b, 'frame', s === 'metal' ? 0.336 : 0.306, 0.026, s === 'metal' ? 0.03 : 0.022, 0, h - 0.049, z, 0, { r: 0.005 }); legs(b, P.legk, 0.44, 0.4, h - 0.037, { slot: s, in: 0.062, splay: 0.055, r0: 0.0105, r1: 0.0175 });
  },
  // 後ろ脚から背まで1本で曲げ、間に薄い板を交差させる
  cross(b, P) {
    const h = 0.45, yr = h - (soft(b, 'seat') ? 0.044 : 0.026), zb = (y) => (y < h ? -0.188 - 0.05 * ((h - y) / h) ** 1.4 : -0.188 - 0.085 * ((y - h) / 0.4) ** 1.15);
    wd(b, 'frame', mir([[-0.2, -0.003, zb(0), 0.0125], [-0.192, 0.2, zb(0.2), 0.0145], [-0.186, h - 0.02, zb(h), 0.0155], [-0.196, 0.6, zb(0.6), 0.0148], [-0.203, 0.73, zb(0.73), 0.0142], [-0.178, 0.832, zb(0.832), 0.0142], [-0.1, 0.868, zb(0.868), 0.0145], [0, 0.878, zb(0.878), 0.015]]), { n: 72, m: 12, up: [0, 0, 1], floor: 1 });
    LR((e) => { turned(b, 'frame', [e * 0.212, -0.003, 0.205], [e * 0.166, yr + 0.002, 0.152], [[0, 0.0105], [0.1, 0.0122], [0.5, 0.0152], [0.84, 0.0172], [0.9, 0.0195], [0.93, 0.0165], [1, 0.0175]], { floor: 1, seg: 16, n: 16 }); });
    LR((e) => wd(b, 'frame', [[0, e > 0 ? 0 : 0], [0.25], [0.5], [0.75], [1]].map(([t]) => { const y = lerp(0.492, 0.818, t), x = e * lerp(0.184, -0.176, t); return [x, y, zb(y) - 0.012 * sin(t * PI) + 0.0036 * e, 0.0125 + 0.0025 * abs(t - 0.5) * 2, 0.0034]; }), { n: 18, m: 12, e: 3.4, up: [e * 0.62, 0.62, 0] }));
    const yc = lerp(0.492, 0.818, 0.184 / 0.36), c = zb(yc) - 0.012; b.add('metal', stud([0, yc, c + 0.007], [0, 0, 1], 0.0078, 0.0026, 18), sphere(0.0036, 10).s(1, 1, 0.6).t(0, yc, c + 0.0098)); LR((e) => { b.add('metal', stud([e * 0.168, 0.811, zb(0.811) + 0.0145], [0, 0, 1], 0.0045), stud([e * 0.186, 0.497, zb(0.497) + 0.0148], [0, 0, 1], 0.0045)); b.add('metal', rod([e * 0.192, yr, -0.196], [e * 0.158, yr, -0.163], 0.004, 0.004, 10)); });
    // 四方の低いアーチの筋交い
    const arc = (A, B, q) => wd(b, 'frame', [0, 0.12, 0.32, 0.5, 0.68, 0.88, 1].map((t, i) => [lerp(A[0], B[0], t) + q[0] * min(1, 3 * t, 3 - 3 * t), [0.225, 0.318, 0.395, 0.408, 0.395, 0.318, 0.225][i], lerp(A[1], B[1], t) + q[1] * min(1, 3 * t, 3 - 3 * t), 0.0072]), { n: 26, m: 9, up: [0.3, 0.1, 0.3] }); arc([-0.188, 0.176], [0.188, 0.176], [0, 0.002]); LR((e) => arc([e * 0.187, 0.177], [e * 0.191, -0.205], [-e * 0.008, 0])); arc([-0.19, -0.206], [0.19, -0.206], [0, 0.027]);
    seatOn(b, 'seat', 0.43, 0.4, h + 0.012, { k: 0.92, z: 0.004, rc: 0.075, e: 3.6, wth: 0.032, cut: 0.02, dip: 0.012 }); b.add('frame', limb([[-0.17, 0.165], [0, 0.18], [0.17, 0.165], [0.183, 0], [0.163, -0.168], [0, -0.18], [-0.163, -0.168], [-0.183, 0]].map(([x, z]) => [x, yr, z, 0.0175, 0.0095]), { closed: true, n: 56, m: 10, e: 3.2 }));
  },
  // アーチ形の背。布や革なら縦ひだの詰め物、木なら細い桟
  arch(b, P) {
    const h = 0.452, s = metalLeg(P.legk), W = 0.4, y0 = 0.5, y1 = 0.9, ln = (y) => -0.19 - 0.17 * (y - h), bw = (x) => 0.42 * x * x, sf = soft(b, 'seat'), hr = h - (sf ? 0.056 : 0.028), fk = sf ? 1 : 0.965, A = [[-W / 2, hr - 0.014], [-W / 2 - 0.002, 0.56], [-W / 2, 0.7], [-W * 0.44, 0.79], [-W * 0.27, 0.866], [0, 0.9]];
    wd(b, 'frame', mir(A.map(([x, y]) => [x, y, ln(y) + bw(x) - 0.004, 0.0145, 0.0115])), { n: 60, m: 14, e: 3, up: (p, t) => [0, 0.17, 1], cap: 0.004 });
    if (sf) { const d = y1 - y0 - 0.008, w = W - 0.02, p = pad(w, 0.05, d, { rc: 0.03, roll: 0.016, dome: 0.006, bulge: 0.004, cell: 0.0125, bottom: true, wr: 0.35, quilt: (x) => 0.0085 * (abs(sin(((x / w) * 7 + 0.5) * PI)) ** 0.45 - 0.6), pipe: 0 }); p.do((g) => warp(g, (x, y, z) => { const t = max(0, -z / (d / 2)), a = x / (w / 2), X = x * sqrt(max(0.02, 1 - t * t * 0.5)), Z = z < 0 ? z * sqrt(max(0.02, 1 - a * a * 0.5)) : z, Y = (y0 + y1) / 2 - Z - 0.004; return [X, Y, ln(Y) + bw(X) + y]; })).to(b, 'seat'); }
    else { for (let k = -3; k <= 3; k++) { const x = k * 0.047, yt = 0.9 - 0.11 * (abs(x) / (W / 2)) ** 2 - 0.2 * (abs(x) / (W / 2)) ** 5; wd(b, 'frame', [[x * 0.9, h - 0.02], [x * 0.95, 0.6], [x, 0.75], [x * 1.03, yt - 0.006]].map(([X, y], i) => [X, y, ln(y) + bw(X) - 0.006 - 0.008 * sin(i), [0.0052, 0.0072, 0.0062, 0.005][i]]), { n: 9, m: 9, up: [0, 0, 1] }); } }
    LR((e) => b.add('metal', stud([e * (W / 2 + 0.0112), hr + 0.002, ln(hr) + bw(W / 2) - 0.004], [e, 0, 0], 0.0052))); seatOn(b, 'seat', 0.45, 0.43, h + 0.014, { k: 0.9, z: 0.01, th: 0.056, rc: 0.07 }); b.add('frame', limb([[-0.185 * fk, 0.178 * fk], [0, 0.2 * fk], [0.185 * fk, 0.178 * fk], [0.19, 0], [0.179, -0.176], [0, -0.194], [-0.179, -0.176], [-0.19, 0]].map(([x, z]) => [x, hr, z + 0.004, 0.017, 0.0115]), { closed: true, n: 56, m: 10, e: 4 })); legs(b, P.legk, 0.45, 0.43, hr + 0.011, { slot: s, in: 0.055, splay: 0.05, r0: 0.0105, r1: 0.0185 });
  },
  // 喫茶店の曲げ木いす。丸い座の輪、内と外の二重の輪の背、足元の輪
  bent(b, P) {
    const y = 0.45, r = 0.202, zb = (t) => -0.17 - 0.215 * (t - y) ** 1.05 * (t > y ? 1 : 0), C = (R, n, f) => Array.from({ length: n }, (_, k) => f(cos((k / n) * TAU) * R, sin((k / n) * TAU) * R));
    wd(b, 'frame', C(r, 12, (x, z) => [x, y - 0.017, z, 0.0168, 0.0172]), { closed: true, n: 64, m: 14, e: 3.4 }); const at = surf((s, t) => [s, y - 0.0045 - 0.006 * (1 - (s * s + t * t) / 0.035), -t]), pl = C(0.187, 44, (x, z) => [x, z]); weaveIn(b, pl, at); b.add('weave', tube(C(0.186, 40, (x, z) => [x, y - 0.0008, z]), 0.0022, 6, { closed: true }));
    wd(b, 'frame', mir([[-0.19, -0.003, -0.238, 0.0112], [-0.176, 0.18, -0.206, 0.0128], [-0.158, 0.4, -0.166, 0.0142], [-0.163, 0.5, -0.176, 0.0142], [-0.186, 0.66, -0.213, 0.0134], [-0.176, 0.79, -0.243, 0.0128], [-0.108, 0.873, -0.262, 0.0126], [0, 0.898, -0.268, 0.0128]]), { n: 84, m: 12, up: [0, 0, 1], floor: 1 });
    wd(b, 'frame', mir([[-0.086, y - 0.012, -0.186, 0.0098], [-0.092, 0.54, -0.196, 0.0098], [-0.112, 0.66, -0.216, 0.0094], [-0.1, 0.755, -0.236, 0.0092], [-0.055, 0.804, -0.247, 0.0092], [0, 0.817, -0.25, 0.0094]]), { n: 56, m: 10, up: [0, 0, 1] });
    LR((e) => turned(b, 'frame', [e * 0.176, -0.003, 0.186], [e * 0.138, y - 0.03, 0.136], [[0, 0.0098], [0.08, 0.0112], [0.45, 0.0142], [0.8, 0.0165], [0.875, 0.0172], [0.895, 0.0208], [0.925, 0.0208], [0.945, 0.0172], [1, 0.0185]], { floor: 1, seg: 18, n: 26 }));
    wd(b, 'frame', C(0.207, 10, (x, z) => [x, 0.196, z - 0.014, 0.0098]), { closed: true, n: 56, m: 10 }); LR((e) => { b.add('metal', stud([e * 0.176, 0.42, -0.176], unit([e, 0, -0.5]), 0.0046), stud([e * 0.164, 0.196, 0.18], unit([e, 0, 1]), 0.0042)); });
  },
  // はしご形の背と、紐を編んだ座
  cord(b, P) {
    const h = 0.45, w = 0.44, d = 0.4, zk = -d / 2, pz = (y) => (y < h ? zk - 0.03 * ((h - y) / h) ** 1.5 : zk - 0.075 * ((y - h) / 0.45) ** 1.2), k = 0.9;
    LR((e) => { const x = (e * w) / 2; wd(b, 'frame', [[x * k * 1.0, -0.003, pz(0), 0.0125], [x * k, 0.16, pz(0.16), 0.0158], [x * k, 0.36, pz(0.36), 0.0178], [x * k, 0.5, pz(0.5), 0.0172], [x * k, 0.72, pz(0.72), 0.0142], [x * k, 0.885, pz(0.885), 0.0115]], { n: 26, m: 14, up: [0, 0, 1], floor: 1, cap: 0.011 }); wd(b, 'frame', [[x, -0.003, d / 2, 0.0125], [x, 0.16, d / 2, 0.0162], [x, 0.34, d / 2, 0.0185], [x, h + 0.012, d / 2, 0.0165]], { n: 18, m: 14, up: [0, 0, 1], floor: 1, cap: 0.0105 }); });
    b.add('weave', bend(cords(b, 'weave', w, d, { rr: 0.0128, notch: 0.0175 }), (x, y, z) => [x * lerp(k, 1, z / d + 0.5), y + h - 0.004, z]));
    [[0.565, 0.0185, 0.022], [0.69, 0.0195, 0.0245], [0.822, 0.022, 0.0315]].forEach(([y, a, m]) => { const z = pz(y), X = (w / 2) * k; wd(b, 'frame', mir([[-X, y, z, a, 0.0052], [-X * 0.72, y + 0.003, z - 0.017, a * 1.06, 0.0056], [-X * 0.36, y + 0.007, z - 0.028, m, 0.0056], [0, y + 0.009, z - 0.032, m * 1.04, 0.0056]]), { n: 26, m: 14, e: 3.6, up: [0, 1, -0.17] }); });
    LR((e) => { const X = (e * w) / 2; swell(b, 'frame', [X, 0.165, d / 2], [X * k, 0.165, pz(0.165)], 0.0102); swell(b, 'frame', [X, 0.29, d / 2], [X * k, 0.29, pz(0.29)], 0.0102); }); swell(b, 'frame', [-w / 2, 0.225, d / 2], [w / 2, 0.225, d / 2], 0.0108); swell(b, 'frame', [(-w / 2) * k, 0.215, pz(0.215)], [(w / 2) * k, 0.215, pz(0.215)], 0.0102);
  },
  // 削り出しの笠木。背では薄く高く、ひじ先では平たく広い1本が後ろへ回る
  carve(b, P) {
    const h = 0.452, y = 0.668, ry = soft(b, 'seat') ? 0.392 : 0.421;
    LR((e) => { wd(b, 'frame', [[e * 0.258, -0.003, 0.232, 0.0108], [e * 0.252, 0.16, 0.22, 0.0148], [e * 0.248, 0.38, 0.207, 0.0188], [e * 0.25, 0.5, 0.197, 0.0172], [e * 0.257, 0.6, 0.182, 0.0135], [e * 0.262, y - 0.002, 0.17, 0.0125]], { n: 26, m: 14, up: [0, 0, 1], floor: 1 }); wd(b, 'frame', [[e * 0.236, -0.003, -0.262, 0.0108], [e * 0.227, 0.16, -0.226, 0.0148], [e * 0.219, 0.38, -0.193, 0.0188], [e * 0.221, 0.5, -0.19, 0.0172], [e * 0.226, 0.62, -0.203, 0.0132], [e * 0.229, 0.7, -0.216, 0.0115]], { n: 26, m: 14, up: [0, 0, 1], floor: 1 }); });
    wd(b, 'frame', mir([[-0.262, y, 0.225, 0.0078, 0.0165], [-0.268, y + 0.002, 0.15, 0.0108, 0.0232], [-0.276, y + 0.008, 0.04, 0.0112, 0.0268], [-0.272, y + 0.024, -0.08, 0.0145, 0.0225], [-0.242, y + 0.05, -0.19, 0.0262, 0.0152], [-0.168, y + 0.078, -0.268, 0.0405, 0.0116], [-0.082, y + 0.092, -0.3, 0.0465, 0.0104], [0, y + 0.096, -0.31, 0.0482, 0.0102]]), { n: 84, m: 20, e: 2.5, cap: 0.0075, up: (p) => [0, 1, -0.24 * smooth(0, -0.25, p[2])] });
    LR((e) => { b.add('frame', solid(cyl(0.0082, 0.0082, 0.0014, 0.0004, 16), 0, gr(b), { s: 5 }).t(e * 0.264, y + 0.0118, 0.169), box(0.0148, 0.0016, 0.0016, 0.0003, { seg: 1 }).ry(0.5 * e).t(e * 0.264, y + 0.0126, 0.169)); });
    const rail = (A, B, a = 0.021) => wd(b, 'frame', [[...A, a * 0.92, 0.0092], [...A.map((x, i) => lerp(x, B[i], 0.5) + (i === 1 ? -0.004 : 0)), a * 0.72, 0.0092], [...B, a * 0.92, 0.0092]], { n: 12, m: 12, e: 4 }); rail([-0.246, ry, 0.206], [0.246, ry, 0.206]); rail([-0.219, ry, -0.193], [0.219, ry, -0.193]); LR((e) => rail([e * 0.247, ry, 0.206], [e * 0.219, ry, -0.193]));
    seatOn(b, 'seat', 0.455, 0.43, h + 0.016, { k: 0.885, z: 0.008, th: 0.054, rc: 0.055, wth: 0.026 });
  },
};
def('chair', { name: 'いす', cat: '座る', place: 'floor', slots: { frame: { label: '枠', set: 'metal', role: 'wood', kinds: ['wood'] }, seat: { label: '座面', set: 'fabric', role: 'main', kinds: ['wood', 'leather', 'linen', 'velvet', 'paint'], free: 1 }, weave: { label: '編み', set: 'weave', role: 'textile', kinds: ['cane'], color: '#d9b67c' }, metal: { label: '金具', set: 'metal', role: 'metal', kinds: ['metal', 'brushed'], free: 1 } },
  params: { form: opt('形', { carve: '削り出しの背', shell: '一体成形', spindle: '細い背棒', cane: '籐の片持ち', bent: '曲げ木', cord: '編み座', ply: '曲げ板', cross: '交差の背', arch: 'アーチ背' }), legk: opt('脚', pick(LEG, 'taper', 'pin', 'hair', 'sled')) },
  build(b, P, R) { CHAIR[P.form](b, P, R); if (P.legk === 'taper' && ['shell', 'ply', 'arch'].includes(P.form)) { const p = b.parts.frame.p; for (let k = 1; k < p.length; k += 3) if (p[k] < 0.006) p[k] = max(0, (p[k] - 0.002) * 1.5); } } }); // 開いた脚は底が斜めに浮くので、床に沿って平らにする

def('stool', { name: 'スツール', cat: '座る', place: 'floor', surface: 1, slots: { top: { label: '座面', set: 'fabric', role: 'sub', kinds: ['wood', 'boucle', 'velvet', 'terrazzo'], free: 1 }, leg: { label: '脚', set: 'metal', role: 'wood', kinds: ['wood', 'metal'] } }, params: { form: opt('形', { three: '三本脚', drum: '太鼓', hour: 'くびれ', cube: '積み木', pouf: 'まる座' }), h: num('高さ', 0.4, 0.48, 0.02) },
  build(b, P, R) { const h = P.h, r = 0.18; if (P.form === 'three') { b.add('top', lathe(round2([[0, 0], [r, 0, 0.012], [r, 0.035, 0.014], [0, 0.028]], false, 5), 48).t(0, h - 0.035, 0)); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; b.add('leg', rod([Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [Math.cos(a) * 0.11, h - 0.03, Math.sin(a) * 0.11], 0.012, 0.018)); } } else if (P.form === 'pouf') { const n = 12; b.add('top', lathe([[0, 0], ...Array.from({ length: 19 }, (_, k) => { const a = lerp(-Math.PI / 2, Math.PI / 2, k / 18); return [0.13 + 0.15 * Math.cos(a) ** 0.8, h * 0.45 * (1 + Math.sin(a) * 0.98)]; }), [0, h * 0.86]], 96, { shape: (a) => 1 - 0.06 * Math.abs(Math.sin((a * n) / 2)) ** 0.35 * 0 - 0.055 * (1 - Math.abs(Math.sin((a * n) / 2)) ** 0.5) })); b.add('leg', sphere(0.018, 16).s(1, 0.5, 1).t(0, h * 0.86, 0)); } else if (P.form === 'cube') { b.add('top', box(0.36, h * 0.5, 0.34, 0.03, { seg: 5 }).t(0, h * 0.75, 0)); for (const s of [-1, 1]) b.add('leg', cyl(0.08, 0.08, h * 0.5 - 0.002, 0.01, 36).t(s * 0.09, 0, 0)); } else if (P.form === 'drum') { b.add('leg', cyl(0.155, 0.155, h - 0.09, 0.012, 48)); b.add('top', cushion(0.34, 0.1, 0.34, { r: 0.045, puff: 0.02 }).map((x, y, z) => { const m = Math.max(Math.abs(x), Math.abs(z)), l = Math.hypot(x, z) || 1, k = m / l; return [x * k * 1.06, y, z * k * 1.06]; }).t(0, h - 0.045, 0)); } else b.add('leg', lathe([[0, 0], ...Array.from({ length: 23 }, (_, k) => { const t = k / 22; return [0.1 + 0.08 * Math.abs(t * 2 - 1) ** 1.8, t * (h - 0.05)]; }), [0, h - 0.05]], 48)), b.add('top', cyl(0.185, 0.185, 0.05, 0.02, 48).t(0, h - 0.05, 0)); } });

def('floorcushion', { name: 'ざぶとん', cat: '座る', place: 'floor', slots: { body: { label: '生地', set: 'fabric', role: 'textile', kinds: ['linen', 'knit', 'velvet', 'boucle'] }, tie: { label: '留め糸', set: 'fabric', role: 'accent', kinds: ['linen'] } }, params: { form: opt('形', { sq: '四角', round: '丸', bean: 'ビーズ' }), s: num('大きさ', 0.5, 0.64, 0.02) },
  build(b, P, R) { const s = P.s; if (P.form === 'bean') { b.add('body', lathe([[0, 0], ...Array.from({ length: 21 }, (_, k) => { const t = k / 20, a = lerp(-Math.PI / 2, Math.PI / 2, t); return [0.42 * Math.cos(a) ** 0.75 * (1 - 0.32 * t * t) + 0.012, 0.3 + 0.3 * Math.sin(a)]; }), [0, 0.6]], 72, { shape: (a, y) => 1 - 0.028 * (1 - Math.abs(Math.sin(a * 3)) ** 0.4) + 0.05 * Math.cos(a) * smooth(0.2, 0.6, y) }).map((x, y, z) => { const d = Math.exp(-((x) ** 2 + (z - 0.1) ** 2) / 0.05); return [x, Math.max(0, y - 0.13 * d * smooth(0.2, 0.5, y)), z - 0.08 * smooth(0.25, 0.6, y)]; })); return; } let c = cushion(s, 0.1, s, { r: 0.04, puff: 0.05, bottom: 0, side: -0.01, pinch: 0.5, tuft: [[0, 0, 0.05, 0.06]] }); if (P.form === 'round') c = c.map((x, y, z) => { const m = Math.max(Math.abs(x), Math.abs(z)), l = Math.hypot(x, z) || 1, k = m / l; return [x * k * 1.08, y, z * k * 1.08]; }); b.add('body', c.t(0, 0.05, 0)); b.add('tie', sphere(0.014, 12).s(1, 0.6, 1).t(0, 0.104, 0)); } });

def('bench', { name: 'ベンチ', cat: '座る', place: 'floor', surface: 1, slots: { top: { label: '座面', set: 'fabric', role: 'main', kinds: ['wood', 'leather', 'boucle', 'rattan'], free: 1 }, leg: { label: '脚', set: 'metal', role: 'wood', kinds: ['wood', 'metal', 'paint'] } }, params: { w: num('幅', 0.9, 1.5, 0.1), legk: opt('脚', pick(LEG, 'taper', 'sled', 'drum', 'hair')), pad: opt('座面', { flat: '板', pad: 'クッション', slat: 'すのこ' }) },
  build(b, P, R) { const h = 0.43, D = 0.38; legs(b, P.legk, P.w, D, h - 0.04, { in: 0.1, R: 0.045 }); if (P.pad === 'slat') { for (let k = 0; k < 7; k++) b.add('top', box(P.w, 0.026, 0.036, 0.008).uv(R(), R()).t(0, h - 0.02, (k / 6 - 0.5) * (D - 0.04))); for (const s of [-1, 1]) b.add('leg', box(0.04, 0.02, D - 0.03, 0.004).t(s * P.w * 0.34, h - 0.043, 0)); } else { b.add(P.pad === 'pad' ? 'leg' : 'top', box(P.w, 0.03, D, 0.01).t(0, h - 0.027, 0)); if (P.pad === 'pad') b.add('top', cushion(P.w - 0.01, 0.075, D - 0.01, { r: 0.03, puff: 0.012, bottom: 0, tuft: Array.from({ length: 5 }, (_, k) => [(k / 4 - 0.5) * P.w * 0.78, 0, 0.014, 0.05]) }).t(0, h + 0.025, 0)); } } });
export { throwPillow };
