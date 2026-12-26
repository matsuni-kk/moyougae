// 布と革の道具。詰め物（縫い目・玉縁・寄せひだ）、ふくらむ袋、垂れる布、房。どれも作る時に一度だけ計算する。
import { G, tube, sphere, sweep, ring, rng, lerp, clamp, smooth, rad, TAU, spline, round2, rrect } from './geo.js';

const { abs, sin, cos, sqrt, exp, hypot, min, max, round, floor, PI, sign } = Math;

// 同じ位置の点をまとめる。文字の鍵だと数千点で遅いので数の鍵にする
export function weldIds(p, q = 1e-4) {
  const n = p.length / 3, id = new Int32Array(n), m = new Map(); let c = 0;
  for (let k = 0; k < n; k++) { const key = (round(p[k * 3] / q) + 32000) + (round(p[k * 3 + 1] / q) + 32000) * 65536 + (round(p[k * 3 + 2] / q) + 32000) * 4294967296; let v = m.get(key); if (v === undefined) { v = c++; m.set(key, v); } id[k] = v; }
  id.count = c; return id;
}
export function renorm(g, q) {
  const P = g.p, I = g.i, id = weldIds(P, q), A = new Float64Array(id.count * 3);
  for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (let j = 0; j < 3; j++) { const t = id[I[k + j]] * 3; A[t] += nx; A[t + 1] += ny; A[t + 2] += nz; } }
  for (let k = 0; k < id.length; k++) { const t = id[k] * 3, l = hypot(A[t], A[t + 1], A[t + 2]) || 1; g.n[k * 3] = A[t] / l; g.n[k * 3 + 1] = A[t + 1] / l; g.n[k * 3 + 2] = A[t + 2] / l; }
  return g;
}
export function warp(g, fn, q) { const P = g.p; for (let k = 0; k < P.length; k += 3) { const r = fn(P[k], P[k + 1], P[k + 2]); P[k] = r[0]; P[k + 1] = r[1]; P[k + 2] = r[2]; } return renorm(g, q); }
// 表が内を向いていたら裏返す。開いた面でも、中心から見た体積の符号で決まる
export function outward(g) { const p = g.p, I = g.i, n = p.length / 3; let cx = 0, cy = 0, cz = 0, v = 0; for (let k = 0; k < p.length; k += 3) { cx += p[k] / n; cy += p[k + 1] / n; cz += p[k + 2] / n; } for (let j = 0; j < I.length; j += 3) { const a = I[j] * 3, b = I[j + 1] * 3, c = I[j + 2] * 3, ax = p[a] - cx, ay = p[a + 1] - cy, az = p[a + 2] - cz, bx = p[b] - cx, by = p[b + 1] - cy, bz = p[b + 2] - cz, dx = p[c] - cx, dy = p[c + 1] - cy, dz = p[c + 2] - cz; v += ax * (by * dz - bz * dy) - ay * (bx * dz - bz * dx) + az * (bx * dy - by * dx); } if (v < 0) { for (let j = 0; j < I.length; j += 3) { const t = I[j]; I[j] = I[j + 1]; I[j + 1] = t; } for (let k = 0; k < g.n.length; k++) g.n[k] = -g.n[k]; } return g; }

// ---- しわと寄せひだ（平らに広げた布の上での凹凸。単位 m） ----
// 1本のひだ [x, z, 向きx, 向きz, 長さ, 幅, 深さ, 曲がり]。根元が深く、先へ行くほど広く浅い
export const fold = (x, z, a, L, W, A, k = 0) => [x, z, cos(a), sin(a), L, W, A, k];
export function foldAt(F, x, z) { let s = 0; for (let i = 0; i < F.length; i++) { const f = F[i], rx = x - f[0], rz = z - f[1], t = rx * f[2] + rz * f[3]; if (t < -0.01 || t > f[4]) continue; const e = 1 - max(t, 0) / f[4], c = (rz * f[2] - rx * f[3] - f[7] * t * t) / (f[5] * (1.75 - 0.95 * e)); if (c > 2.4 || c < -2.4) continue; const q = c * c; s -= f[6] * e * (0.35 + 0.65 * e) * (1 - 0.95 * q) * exp(-q); } return s; }
// ボタンの引きつれ：へこみと、そこから放射する不ぞろいなひだ
export function starFolds(R, x, z, r, A, n = 7) { const F = [], a0 = R() * TAU; for (let k = 0; k < n; k++) F.push(fold(x, z, a0 + ((k + R.r(-0.28, 0.28)) / n) * TAU, r * R.r(0.75, 1.5), max(0.008, r * 0.13) * R.r(0.8, 1.3), A * R.r(0.5, 1.1), R.r(-1.5, 1.5))); return F; }
const wob = (x, z, p) => sin(x * 9.1 + 1.6 * sin(z * 6.3 + p) + p) * 0.5 + sin(z * 11.7 + 1.4 * sin(x * 7.9 - p) + p * 2.1) * 0.32 + sin((x + z) * 17.3 + p * 1.7) * 0.18;
export { wob };
// 菱形のボタン留め。p:小さいほど溝の肩が角ばる。a,b が整数の線が寄せひだ、両方が整数の点がボタン
export const diamond = (px, py, H, o = {}) => (s, t) => { const a = s / px + t / py, b = s / px - t / py, fa = abs(sin(a * PI)), fb = abs(sin(b * PI)), da = a - round(a), db = b - round(b), ds = ((da + db) / 2) * px, dt = ((da - db) / 2) * py, rr = (o.r ?? 0.3) * min(px, py * 0.7); return H * (1 - (o.line ?? 0.5) * (1 - (fa * fb) ** (o.p ?? 0.36)) - (o.dip ?? 0.62) * exp(-(ds * ds + dt * dt) / (rr * rr))); };
export function diamondPts(px, py, s0, s1, t0, t1) { const out = []; for (let i = Math.ceil((t0 * 2) / py); i <= floor((t1 * 2) / py); i++) for (let j = Math.ceil((s0 * 2) / px); j <= floor((s1 * 2) / px); j++) if (((i + j) & 1) === 0) out.push([(j * px) / 2, (i * py) / 2]); return out; }
// 縦ひだ・四角の刺し縫い。溝が鋭く、間が丸くふくらむ
export const channels = (p, H, ph = 0) => (s) => H * (abs(sin((s / p + ph) * PI)) ** 0.42 - 0.35);
export const squares = (px, pz, H, x0 = 0, z0 = 0) => (x, z) => { const a = abs(sin(((x - x0) / px) * PI)), b = abs(sin(((z - z0) / pz) * PI)); return H * (min(a ** 0.4, b ** 0.4) * 0.55 + (a * b) ** 0.5 * 0.45); };

// ---- 縫い目つきの詰め物 ----
const LINE = [0, 0.004, 0.011, 0.022, 0.038];
const cuts = (L, cell, E) => { const H = L / 2, e = E.filter((x) => x < H * 0.7), l = e[e.length - 1] || 0, n = max(1, round((L - 2 * l) / cell)), out = e.map((x) => x - H); for (let k = 1; k < n; k++) out.push(-H + l + ((L - 2 * l) * k) / n); for (let k = e.length - 1; k >= 0; k--) out.push(H - e[k]); return out; };
// 中心が原点、w×h×d。上板は縫い目から急に立ち上がって中央へ盛り上がり、側面の帯は少し張る。
// fan:見えない底を少ない面でふさぐ edge:縁の細かさ snapX/snapZ:溝の位置へ格子を合わせる
// o: rc平面の角 roll縁の立ち上がり dome中央の盛り上がり bulge側面の張り wr縫いじわの強さ tuft[[x,z,深さ,半径]] sit[[x,z,深さ,半径]] quilt(x,z) cell細かさ bottom下も膨らませる
export function pad(w, h, d, o = {}) {
  const R = rng((o.seed ?? 1) * 101 + 7), rc = min(o.rc ?? 0.04, w * 0.49, d * 0.49), cell = o.cell ?? 0.017, roll = min(o.roll ?? 0.02, h * 0.45), re = min(o.re ?? 0.055, w * 0.48, d * 0.48), dome = o.dome ?? 0.012, bulge = o.bulge ?? 0.007, wr = o.wr ?? 1, seam = o.seam ?? 0.003, ph = R() * 9, both = o.bottom === true, yT = h / 2 - roll, yB = -h / 2 + (both ? roll : min(0.004, h * 0.1)), und = o.und ?? 0.0022, asym = o.asym ?? 1;
  const ln = o.edge || LINE, snap = (A, G2) => { for (const g of G2 || []) { let b = 0; A.forEach((x, k) => { if (abs(x - g) < abs(A[b] - g)) b = k; }); if (b > ln.length && b < A.length - ln.length) A[b] = g; } return A; }, X = snap(cuts(w, cell, ln), o.snapX), Z = snap(cuts(d, cell, ln), o.snapZ), Y = cuts(yT - yB, o.cellY ?? 0.03, [0, 0.006, 0.016]), nx = X.length, nz = Z.length, ny = Y.length, hx = w / 2 - rc, hz = d / 2 - rc;
  const plan = (x, z) => { const a = max(abs(x) - hx, 0) / rc, b = max(abs(z) - hz, 0) / rc, sx = x < 0 ? -1 : 1, sz = z < 0 ? -1 : 1; return [a > 0 ? sx * (hx + rc * a * sqrt(1 - (b * b) / 2)) : x, b > 0 ? sz * (hz + rc * b * sqrt(1 - (a * a) / 2)) : z]; };
  const dist = (x, z) => { const a = abs(x) - hx, b = abs(z) - hz; return rc - hypot(max(a, 0), max(b, 0)) - min(max(a, b), 0); };
  // 縫いじわ：縁から内へ。角ほど密で長い
  const mk = () => { const F = [], amp = 0.0034 * wr; if (!wr) return F; const W = max(0.0085, cell * 0.72); for (const ax of [0, 1]) for (const g of [-1, 1]) { const len = ax ? d : w; let s = -len / 2 + 0.012; while (s < len / 2 - 0.01) { const e = 1 - smooth(0, 0.16, len / 2 - abs(s)), lean = R.r(-0.35, 0.35) + (ax ? -g : g) * (s < 0 ? 1 : -1) * e * 0.75, x = ax ? (g * w) / 2 : s, z = ax ? s : (g * d) / 2, a = ax ? (g > 0 ? PI : 0) : (-g * PI) / 2; F.push(fold(x, z, a + lean, R.r(0.028, 0.06) * (1 + 1.7 * e) * (o.wl ?? 1), W * R.r(0.8, 1.35), amp * R.r(0.25, 1) * (0.75 + 0.9 * e), R.r(-3, 3))); s += R.r(0.026, 0.075) * (1 - 0.35 * e) / (o.wd ?? 1); } } return F; };
  const F = mk(), Fb = both ? mk() : F, tuft = o.tuft || [], sit = o.sit || [], q = o.quilt; for (const [x, z, dp, r] of tuft) F.push(...starFolds(R, x, z, r, dp * 0.3 * (o.star ?? 1), o.starN ?? 7));
  if (o.lines) for (const l of o.lines) F.push(l);
  const crown = (x, z, bot) => { const D = dist(x, z), e = clamp(D / re), a = x / (w / 2), c = z / (d / 2); let y = (bot && !both ? 0 : 1) * (roll * sqrt(1 - (1 - e) * (1 - e)) + dome * max(0, 1 - abs(a) ** 2.4) * max(0, 1 - abs(c) ** 2.4)); const k = smooth(0, 0.02, D); y += k * (foldAt(bot ? Fb : F, x, z) + und * wob(x, z, ph + (bot ? 3 : 0)) * smooth(0, 0.08, D)); if (!bot) { for (const [tx, tz, dp, r] of tuft) { const u = hypot(x - tx, z - tz) / r; if (u < 2.4) y -= dp * (0.55 * exp(-u * u * 1.6) + 0.45 * exp(-u * 3.2)); } for (const [tx, tz, dp, r] of sit) { const u2 = ((x - tx) ** 2 + (z - tz) ** 2) / (r * r); y -= k * dp * exp(-u2); } if (q) y += k * q(x, z); } return y; };
  const top = (x, z) => yT + crown(x, z, false);
  const g = new G(), u0 = R() * 3, v0 = R() * 3;
  const face = (bot) => { const b0 = g.p.length / 3; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const [x, z] = plan(X[i], Z[j]); g.v(x, bot ? yB - crown(x, z, true) : yT + crown(x, z, false), z, 0, bot ? -1 : 1, 0, X[i] + u0, Z[j] + v0); } for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = b0 + j * nx + i; const Q = g.p, h = (k) => Q[k * 3 + 1], alt = abs(h(a) - h(a + 1 + nx)) > abs(h(a + 1) - h(a + nx)); bot ? (alt ? g.q(a + 1, a + 1 + nx, a + nx, a) : g.q(a, a + 1, a + 1 + nx, a + nx)) : alt ? g.q(a + nx, a + 1 + nx, a + 1, a) : g.q(a, a + nx, a + 1 + nx, a + 1); } };
  face(false); if (both) face(true);
  // 縁をひと回り
  const rim = []; for (let i = 0; i < nx - 1; i++) rim.push([X[i], Z[0]]); for (let j = 0; j < nz - 1; j++) rim.push([X[nx - 1], Z[j]]); for (let i = nx - 1; i > 0; i--) rim.push([X[i], Z[nz - 1]]); for (let j = nz - 1; j > 0; j--) rim.push([X[0], Z[j]]);
  const E = rim.map(([x, z]) => { const p = plan(x, z), a = max(abs(p[0]) - hx, 0), b = max(abs(p[1]) - hz, 0), l = hypot(a, b) || 1; let nxv = (a / l) * sign(p[0]), nzv = (b / l) * sign(p[1]); return [p[0], p[1], nxv, nzv]; });
  const m = E.length; let cum = 0; const b0 = g.p.length / 3; const ex = (e) => max(0, 1 - abs((abs(e[2]) > abs(e[3]) ? e[1] / (d / 2) : e[0] / (w / 2))) ** 3);
  for (let i = 0; i <= m; i++) { const e = E[i % m]; if (i) { const p = E[i - 1]; cum += hypot(e[0] - p[0], e[1] - p[1]); } const mid = 0.45 + 0.55 * ex(e); let near = 0; for (const f of F) { const c = hypot(e[0] - f[0], e[1] - f[1]); if (c < f[5] * 2.2) near += f[6] * (1 - 0.95 * (c / f[5]) ** 2) * exp(-((c / f[5]) ** 2)); }
    for (let j = 0; j < ny; j++) { const b = (Y[j] / (yT - yB)) * 2, dy = min(Y[j] + (yT - yB) / 2, (yT - yB) / 2 - Y[j]); let off = -seam * exp(-dy / 0.004) + bulge * mid * max(0, 1 - b * b) ** 0.6 - near * 0.8 * exp(-(((yT - yB) / 2 - Y[j]) / 0.03)) * smooth(0, 0.008, dy) + und * 0.8 * wob(cum, Y[j] * 1.3, ph + 5) * smooth(0, 0.03, dy); if (j === 0 || j === ny - 1) off = 0; if (o.side) off += o.side(cum, Y[j], e) * smooth(0, 0.02, dy); g.v(e[0] + e[2] * off, Y[j] + (yT + yB) / 2, e[1] + e[3] * off, e[2], 0, e[3], cum + u0, Y[j] + v0); } }
  for (let i = 0; i < m; i++) for (let j = 0; j < ny - 1; j++) { const a = b0 + i * ny + j; g.q(a, a + 1, a + 1 + ny, a + ny); }
  if (!both && o.fan) { const c0 = g.p.length / 3; for (const e of E) g.v(e[0], yB, e[1], 0, -1, 0, e[0], e[1]); const c = g.v(0, yB, 0, 0, -1, 0, 0, 0); for (let i = 0; i < m; i++) g.tri(c0 + i, c0 + ((i + 1) % m), c); } else if (!both) { const c0 = g.p.length / 3; for (const s of [1, 0.86]) for (const e of E) g.v(e[0] * s, yB, e[1] * s, 0, -1, 0, e[0] * s, e[1] * s); const c = g.v(0, yB, 0, 0, -1, 0, 0, 0); for (let i = 0; i < m; i++) { const j = (i + 1) % m; g.q(c0 + i, c0 + j, c0 + m + j, c0 + m + i); g.tri(c0 + m + i, c0 + m + j, c); } }
  renorm(g);
  // 玉縁
  const loop = (y, r) => { const step = 0.045, P = []; let last = null; for (const e of E) { const corner = abs(e[2] * e[3]) > 0.02; if (last && hypot(e[0] - last[0], e[1] - last[1]) < (corner ? 0.012 : step)) continue; last = e; P.push([e[0] + e[2] * r * 0.35, y + 0.0006 * sin(P.length * 2.7 + ph), e[1] + e[3] * r * 0.35]); } return tube(P, r, 5, { closed: true, up: [0, 1, 0] }); };
  const pr = o.pr ?? 0.0046, out = { body: g, pipe: new G(), btn: new G(), top, yT, yB, E }; if (o.pipe) { out.pipe.add(loop(yT, pr)); if (o.pipe > 1) out.pipe.add(loop(yB, pr)); }
  if (o.btn) for (const [x, z] of tuft) out.btn.add(sphere(o.btn, 10).s(1, 0.55, 1).t(x, top(x, z) + o.btn * 0.25, z));
  if (o.stitch) { const P = E.filter((e, i) => i % 1 === 0).map((e) => [e[0], e[1], e[2], e[3]]), off = o.stitch; let acc = 0; const pitch = 0.0095; for (let i = 0; i < m; i++) { const a = E[i], b = E[(i + 1) % m], L = hypot(b[0] - a[0], b[1] - a[1]); while (acc < L) { const t = acc / L, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), nxv = lerp(a[2], b[2], t), nzv = lerp(a[3], b[3], t), X0 = x - nxv * off, Z0 = z - nzv * off, tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; out.pipe.add(dash([X0, top(X0, Z0) + 0.0003, Z0], [tx, 0, tz], 0.0058, 0.0009)); acc += pitch; } acc -= L; } }
  out.do = (fn) => { for (const k of ['body', 'pipe', 'btn']) if (out[k].p.length) fn(out[k]); return out; };
  out.to = (b, s, sp = s, sb = sp) => { b.add(s, out.body); if (out.pipe.p.length) b.add(sp, out.pipe); if (out.btn.p.length) b.add(sb, out.btn); return out; };
  return out;
}
// 縫い糸の一目。上に少し浮く細い粒
export function dash(p, t, L, r) { const g = new G(), s = [t[2], 0, -t[0]]; const a = [p[0] - t[0] * L / 2, p[1] - r * 0.4, p[2] - t[2] * L / 2], b = [p[0] + t[0] * L / 2, p[1] - r * 0.4, p[2] + t[2] * L / 2]; const V = [a, [p[0] + s[0] * r, p[1] - r * 0.2, p[2] + s[2] * r], b, [p[0] - s[0] * r, p[1] - r * 0.2, p[2] - s[2] * r], [p[0], p[1] + r, p[2]]]; V.forEach((q, i) => { const n = i === 4 ? [0, 1, 0] : [(q[0] - p[0]) * 0.2 / L, 0.8, (q[2] - p[2]) * 0.2 / L]; const l = hypot(...n); g.v(q[0], q[1], q[2], n[0] / l, n[1] / l, n[2] / l, q[0], q[2]); }); for (let k = 0; k < 4; k++) g.tri(k, (k + 1) % 4, 4); const c = (V[1][0] - V[0][0]) * (V[4][2] - V[0][2]) - (V[1][2] - V[0][2]) * (V[4][0] - V[0][0]); if (c > 0) for (let k = 0; k < g.i.length; k += 3) { const q = g.i[k]; g.i[k] = g.i[k + 1]; g.i[k + 1] = q; } return g; }

// ---- 曲面に布を張る。fn(u,v)→位置、D(u,v)→表へのふくらみ ----
export function skin(nu, nv, fn, o = {}) {
  const w = nu + 1, n = w * (nv + 1), P = new Float64Array(n * 3), N = new Float64Array(n * 3), wu = !!o.wu, wv = !!o.wv;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(o.ku ? o.ku[i] : i / nu, o.kv ? o.kv[j] : j / nv), k = (j * w + i) * 3; P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2]; }
  let sg = o.flip ? -1 : 1; const nrm = () => { for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const ia = i > 0 ? i - 1 : wu ? nu - 1 : 0, ib = i < nu ? i + 1 : wu ? 1 : nu, ja = j > 0 ? j - 1 : wv ? nv - 1 : 0, jb = j < nv ? j + 1 : wv ? 1 : nv, a = (j * w + ia) * 3, b = (j * w + ib) * 3, c = (ja * w + i) * 3, d = (jb * w + i) * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = hypot(x, y, z), k = (j * w + i) * 3; if (l < 1e-12) { const r = o.pole ? o.pole(j / nv) : [0, 1, 0]; N[k] = r[0] * sg; N[k + 1] = r[1] * sg; N[k + 2] = r[2] * sg; } else { N[k] = (x / l) * sg; N[k + 1] = (y / l) * sg; N[k + 2] = (z / l) * sg; } } };
  nrm(); const H = o.D && new Float64Array(n); if (o.D) { for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = (j * w + i) * 3, q = (H[k / 3] = o.D(o.ku ? o.ku[i] : i / nu, o.kv ? o.kv[j] : j / nv)); P[k] += N[k] * q; P[k + 1] += N[k + 1] * q; P[k + 2] += N[k + 2] * q; } nrm(); }
  const g = new G(), su = o.su ?? 1, sv = o.sv ?? 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = (j * w + i) * 3; g.v(P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2], (o.ku ? o.ku[i] : i / nu) * su, (o.kv ? o.kv[j] : j / nv) * sv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; if (o.skip && o.skip(i / nu, j / nv)) continue; const alt = H && abs(H[a] - H[a + 1 + w]) > abs(H[a + 1] - H[a + w]); alt ? (sg > 0 ? g.q(a + 1, a + 1 + w, a + w, a) : g.q(a + w, a + 1 + w, a + 1, a)) : sg > 0 ? g.q(a, a + 1, a + 1 + w, a + w) : g.q(a, a + w, a + 1 + w, a + 1); }
  g.at = (i, j) => { const k = ((j < 0 ? j + nv + 1 : j) * w + (i < 0 ? i + nu + 1 : i)) * 3; return [P[k], P[k + 1], P[k + 2]]; }; g.nu = nu; g.nv = nv; return g;
}
// 輪で囲まれた穴をふくらみのある板でふさぐ（ひじ掛けの前板など）。dir:表の向き
export function lid(P, dir, puff = 0.01, o = {}) { const g = new G(), m = P.length, c = o.c || [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / m), K = o.k || [1, 0.94, 0.84, 0.68, 0.46, 0.22], cu = 0.0; K.forEach((s) => P.forEach((p) => { const y = puff * sqrt(max(0, 1 - s ** 3)); g.v(lerp(c[0], p[0], s) + dir[0] * y, lerp(c[1], p[1], s) + dir[1] * y, lerp(c[2], p[2], s) + dir[2] * y, ...dir, abs(dir[0]) > 0.5 ? lerp(c[2], p[2], s) : lerp(c[0], p[0], s), abs(dir[1]) > 0.5 ? lerp(c[2], p[2], s) : lerp(c[1], p[1], s)); })); const e = g.v(c[0] + dir[0] * puff, c[1] + dir[1] * puff, c[2] + dir[2] * puff, ...dir, 0, 0); for (let r = 0; r < K.length - 1; r++) for (let i = 0; i < m; i++) { const j = (i + 1) % m, a = r * m; g.q(a + i, a + j, a + m + j, a + m + i); } const a = (K.length - 1) * m; for (let i = 0; i < m; i++) g.tri(a + i, a + ((i + 1) % m), e); renorm(g); const k = (g.n[e * 3] * dir[0] + g.n[e * 3 + 1] * dir[1] + g.n[e * 3 + 2] * dir[2]) < 0; if (k) { for (let j = 0; j < g.i.length; j += 3) { const t = g.i[j]; g.i[j] = g.i[j + 1]; g.i[j + 1] = t; } for (let j = 0; j < g.n.length; j++) g.n[j] = -g.n[j]; } return g; }

// ---- 簡単な布の計算。点と長さの決まりだけを数十回くり返す ----
export class Cloth {
  constructor(n) { this.n = n; this.x = new Float64Array(n * 3); this.o = new Float64Array(n * 3); this.w = new Float64Array(n).fill(1); this.L = []; }
  set(k, p) { k *= 3; this.x[k] = this.o[k] = p[0]; this.x[k + 1] = this.o[k + 1] = p[1]; this.x[k + 2] = this.o[k + 2] = p[2]; }
  get(k) { k *= 3; return [this.x[k], this.x[k + 1], this.x[k + 2]]; }
  link(a, b, l, k = 1, c = k) { this.L.push(a, b, l, k, c); }
  bake() { const L = this.L, m = (this.m = L.length / 5); this.ab = new Int32Array(m * 2); this.lk = new Float64Array(m * 3); for (let k = 0; k < m; k++) { this.ab[k * 2] = L[k * 5] * 3; this.ab[k * 2 + 1] = L[k * 5 + 1] * 3; for (let j = 0; j < 3; j++) this.lk[k * 3 + j] = L[k * 5 + 2 + j]; } this.L = null; return this; }
  run(steps, o = {}) {
    if (this.L) this.bake(); const { x, o: q, w, ab, lk, m, n } = this, it = o.it ?? 5, dm = o.damp ?? 0.92, gv = o.g ?? 0, F = o.faces, pr = o.press, N = F && new Float64Array(n * 3), col = o.col || [];
    for (let s = 0; s < steps; s++) {
      if (F) { N.fill(0); let V = 0; for (let k = 0; k < F.length; k += 4) { const a = F[k] * 3, b = F[k + 1] * 3, c = F[k + 2] * 3, d = F[k + 3] * 3, ux = x[c] - x[a], uy = x[c + 1] - x[a + 1], uz = x[c + 2] - x[a + 2], vx = x[d] - x[b], vy = x[d + 1] - x[b + 1], vz = x[d + 2] - x[b + 2], nx = (uy * vz - uz * vy) / 2, ny = (uz * vx - ux * vz) / 2, nz = (ux * vy - uy * vx) / 2; V += nx * (x[a] + x[c]) + ny * (x[a + 1] + x[c + 1]) + nz * (x[a + 2] + x[c + 2]); for (const e of [a, b, c, d]) { N[e] += nx; N[e + 1] += ny; N[e + 2] += nz; } } const p = pr * (o.vol ? clamp(3 * (1 - V / 6 / o.vol), -1, 1) : 1); for (let k = 0; k < n * 3; k += 3) { const l = hypot(N[k], N[k + 1], N[k + 2]) || 1, f = (p / l) * w[k / 3]; q[k] -= N[k] * f; q[k + 1] -= N[k + 1] * f; q[k + 2] -= N[k + 2] * f; } }
      for (let i = 0, k = 0; i < n; i++, k += 3) { if (w[i] === 0) { q[k] = x[k]; q[k + 1] = x[k + 1]; q[k + 2] = x[k + 2]; continue; } const vx = (x[k] - q[k]) * dm, vy = (x[k + 1] - q[k + 1]) * dm - gv, vz = (x[k + 2] - q[k + 2]) * dm; q[k] = x[k]; q[k + 1] = x[k + 1]; q[k + 2] = x[k + 2]; x[k] += vx; x[k + 1] += vy; x[k + 2] += vz; }
      for (let r = 0; r < it; r++) { const fw = (r + s) & 1; for (let c = 0; c < m; c++) { const e = fw ? c : m - 1 - c, a = ab[e * 2], b = ab[e * 2 + 1], dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l = sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, L0 = lk[e * 3], k = l > L0 ? lk[e * 3 + 1] : lk[e * 3 + 2]; if (k === 0) continue; const wa = w[a / 3], wb = w[b / 3], ws = wa + wb; if (ws === 0) continue; const f = ((l - L0) / l) * k / ws, fa = f * wa, fb = f * wb; x[a] += dx * fa; x[a + 1] += dy * fa; x[a + 2] += dz * fa; x[b] -= dx * fb; x[b + 1] -= dy * fb; x[b + 2] -= dz * fb; }
        if (col.length && (r === it - 1 || r === (it >> 1))) for (const c of col) for (let i = 0; i < n; i++) if (w[i]) c(x, q, i * 3, i); }
      if (o.each) o.each(this, s);
    } return this;
  }
}
// ぶつかる相手。角の丸い箱・床や座面・押す球
export const hitBox = (c, s, r, th = 0.004, fr = 0.5) => { const hx = s[0] / 2 - r, hy = s[1] / 2 - r, hz = s[2] / 2 - r, R0 = r + th; return (x, q, k) => { const dx = x[k] - c[0], dy = x[k + 1] - c[1], dz = x[k + 2] - c[2], ax = abs(dx) - hx, ay = abs(dy) - hy, az = abs(dz) - hz; if (ax > R0 || ay > R0 || az > R0) return; const mx = max(ax, 0), my = max(ay, 0), mz = max(az, 0), l = hypot(mx, my, mz); if (l > R0) return; if (l > 1e-6) { const f = R0 / l; if (mx) x[k] = c[0] + sign(dx) * (hx + mx * f); if (my) x[k + 1] = c[1] + sign(dy) * (hy + my * f); if (mz) x[k + 2] = c[2] + sign(dz) * (hz + mz * f); } else if (ay >= ax && ay >= az) x[k + 1] = c[1] + sign(dy) * (hy + R0); else if (ax >= az) x[k] = c[0] + sign(dx) * (hx + R0); else x[k + 2] = c[2] + sign(dz) * (hz + R0); for (let j = 0; j < 3; j++) q[k + j] = lerp(q[k + j], x[k + j], fr); }; };
export const hitTop = (f, fr = 0.6) => (x, q, k) => { const y = typeof f === 'number' ? f : f(x[k], x[k + 2]); if (x[k + 1] < y) { x[k + 1] = y; for (let j = 0; j < 3; j++) q[k + j] = lerp(q[k + j], x[k + j], fr); } };
export const hitPlane = (p, n, fr = 0.5) => { const l = hypot(...n), a = n[0] / l, b = n[1] / l, c = n[2] / l, d = p[0] * a + p[1] * b + p[2] * c; return (x, q, k) => { const e = x[k] * a + x[k + 1] * b + x[k + 2] * c - d; if (e < 0) { x[k] -= a * e; x[k + 1] -= b * e; x[k + 2] -= c * e; for (let j = 0; j < 3; j++) q[k + j] = lerp(q[k + j], x[k + j], fr); } }; };
export const hitBall = (c, r) => (x, q, k) => { const dx = x[k] - c[0], dy = x[k + 1] - c[1], dz = x[k + 2] - c[2], l = hypot(dx, dy, dz); if (l < r) { const f = r / (l || 1); x[k] = c[0] + dx * f; x[k + 1] = c[1] + dy * f; x[k + 2] = c[2] + dz * f; } };

// 布1枚。init(u,v)→はじめの位置。長さ lu×lv は変わらないので、縮めて置けばその分ひだになる
export function cloth(nu, nv, lu, lv, init, o = {}) {
  const w = nu + 1, S = new Cloth(w * (nv + 1)), du = lu / nu, dv = lv / nv, dg = hypot(du, dv), kb = o.bend ?? 0.12, ks = o.shear ?? 0.3, kc = o.comp ?? 0.7; S.nu = nu; S.nv = nv; S.lu = lu; S.lv = lv;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) S.set(j * w + i, init(i / nu, j / nv));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = j * w + i; if (i < nu) S.link(a, a + 1, du, 1, kc); if (j < nv) S.link(a, a + w, dv, 1, kc); if (i < nu && j < nv) { S.link(a, a + w + 1, dg, ks); S.link(a + 1, a + w, dg, ks); } if (kb) { if (i < nu - 1) S.link(a, a + 2, du * 2, 0, kb); if (j < nv - 1) S.link(a, a + 2 * w, dv * 2, 0, kb); } }
  return S;
}
// 格子を1段細かくする（なめらかな曲線でつなぐ）
export function finer(P, nu, nv) {
  const w = nu + 1, W = nu * 2 + 1, H = nv * 2 + 1, Q = new Float64Array(W * H * 3), cat = (get, k, n, d) => (k === 0 ? 0.375 * get(0)[d] + 0.75 * get(1)[d] - 0.125 * get(2)[d] : k === n - 1 ? 0.375 * get(n)[d] + 0.75 * get(n - 1)[d] - 0.125 * get(n - 2)[d] : 0.5625 * (get(k)[d] + get(k + 1)[d]) - 0.0625 * (get(k - 1)[d] + get(k + 2)[d]));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) for (let d = 0; d < 3; d++) { const b = j * w * 3 + d, q = (j * 2 * W + i * 2) * 3 + d; Q[q] = P[b + i * 3]; if (i < nu) Q[q + 3] = i === 0 ? 0.375 * P[b] + 0.75 * P[b + 3] - 0.125 * P[b + 6] : i === nu - 1 ? 0.375 * P[b + nu * 3] + 0.75 * P[b + (nu - 1) * 3] - 0.125 * P[b + (nu - 2) * 3] : 0.5625 * (P[b + i * 3] + P[b + i * 3 + 3]) - 0.0625 * (P[b + i * 3 - 3] + P[b + i * 3 + 6]); }
  const r = W * 6; for (let j = 0; j < nv; j++) for (let i = 0; i < W * 3; i++) { const a = j * r + i; Q[a + W * 3] = j === 0 ? 0.375 * Q[a] + 0.75 * Q[a + r] - 0.125 * Q[a + r * 2] : j === nv - 1 ? 0.375 * Q[a + r] + 0.75 * Q[a] - 0.125 * Q[a - r] : 0.5625 * (Q[a] + Q[a + r]) - 0.0625 * (Q[a - r] + Q[a + r * 2]); }
  return Q;
}
export function gridNormals(P, nu, nv) { const w = nu + 1, N = new Float64Array(P.length); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (j * w + max(i - 1, 0)) * 3, b = (j * w + min(i + 1, nu)) * 3, c = (max(j - 1, 0) * w + i) * 3, d = (min(j + 1, nv) * w + i) * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = hypot(x, y, z) || 1, k = (j * w + i) * 3; N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; } return N; }
// 布を厚みのある面にする。表は細かく、裏は粗く、縁は丸く折り返す。side:表の向き（+1/-1）
export function clothG(P, nu, nv, o = {}) {
  const th = o.th ?? 0.006, sg = o.side ?? 1, w = nu + 1, N = gridNormals(P, nu, nv), g = new G(), su = o.su ?? 1, sv = o.sv ?? 1, T = o.lift; const put = (k, h, s) => { const t = k * 3; return g.v(P[t] + N[t] * sg * h, P[t + 1] + N[t + 1] * sg * h, P[t + 2] + N[t + 2] * sg * h, N[t] * sg * s, N[t + 1] * sg * s, N[t + 2] * sg * s, ((k % w) / nu) * su, (floor(k / w) / nv) * sv); };
  for (let k = 0; k < w * (nv + 1); k++) put(k, th / 2, 1); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; sg > 0 ? g.q(a, a + 1, a + 1 + w, a + w) : g.q(a, a + w, a + 1 + w, a + 1); }
  const st = o.back ?? 2, b0 = g.p.length / 3, W = floor(nu / st) + 1, H = floor(nv / st) + 1; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) put(min(j * st, nv) * w + min(i * st, nu), -th / 2, -1); for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { if (o.hide && o.hide((i + 0.5) / (W - 1), (j + 0.5) / (H - 1))) continue; const a = b0 + j * W + i; sg > 0 ? g.q(a, a + W, a + 1 + W, a + 1) : g.q(a, a + 1, a + 1 + W, a + W); }
  const E = rimOf(nu, nv), m = E.length, e0 = g.p.length / 3; E.forEach((k, i) => { const a = E[(i - 1 + m) % m] * 3, c = E[(i + 1) % m] * 3, t = k * 3, tx = P[c] - P[a], ty = P[c + 1] - P[a + 1], tz = P[c + 2] - P[a + 2]; let ox = ty * N[t + 2] - tz * N[t + 1], oy = tz * N[t] - tx * N[t + 2], oz = tx * N[t + 1] - ty * N[t]; const l = hypot(ox, oy, oz) || 1; ox /= l; oy /= l; oz /= l; for (const [h, r] of [[1, 0], [0.5, 0.8], [-0.5, 0.8], [-1, 0]]) { const z = h * th / 2 * sg, y = r * th / 2, nx = ox * r + N[t] * h * sg, ny = oy * r + N[t + 1] * h * sg, nz = oz * r + N[t + 2] * h * sg, q = hypot(nx, ny, nz) || 1; g.v(P[t] + N[t] * z + ox * y, P[t + 1] + N[t + 1] * z + oy * y, P[t + 2] + N[t + 2] * z + oz * y, nx / q, ny / q, nz / q, ((k % w) / nu) * su + y, (floor(k / w) / nv) * sv + z); } });
  for (let i = 0; i < m; i++) for (let s = 0; s < 3; s++) { const a = e0 + i * 4 + s, c = e0 + ((i + 1) % m) * 4 + s; sg > 0 ? g.q(a, a + 1, c + 1, c) : g.q(a, c, c + 1, a + 1); }
  return g;
}
const rimOf = (nu, nv) => { const w = nu + 1, E = []; for (let i = 0; i < nu; i++) E.push(i); for (let j = 0; j < nv; j++) E.push(j * w + nu); for (let i = nu; i > 0; i--) E.push(nv * w + i); for (let j = nv; j > 0; j--) E.push(j * w); return E; };

// ---- ふくらんだ袋（クッション・まくら・ざぶとん）。2枚の布を縁で縫い合わせて中から押す ----
// xy平面に立てて作る（表が +z）。置き方は pose で決め、そのあと col の相手になじませる。
const BAG = new Map();
export function bag(w, h, t, o = {}) {
  const n = o.n ?? 22, nu = n, nv = max(8, round((n * h) / w)), W = nu + 1, F = W * (nv + 1), id = (i, j, s) => (s && i > 0 && j > 0 && i < nu && j < nv ? F + (j - 1) * (nu - 1) + i - 1 : j * W + i), key = [w.toFixed(2), h.toFixed(2), t.toFixed(3), n, o.round ? 1 : 0, o.soft ?? 0, o.v ?? 0, JSON.stringify(o.tuft || 0)].join(); let S = BAG.get(key);
  const lat = (i, j) => { let a = (i / nu) * 2 - 1, b = (j / nv) * 2 - 1; if (o.round) return [((a * sqrt(1 - (b * b) / 2)) * w) / 2, ((b * sqrt(1 - (a * a) / 2)) * h) / 2]; return [(a * w) / 2, (b * h) / 2]; };
  if (!S) { const R = rng(31 + (o.v ?? 0) * 17), ph = R() * 9; S = new Cloth(F + (nu - 1) * (nv - 1)); const faces = [];
    for (const s of [0, 1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = id(i, j, s); if (s && k < F) continue; const [x, y] = lat(i, j), e = max(0, 1 - ((2 * i) / nu - 1) ** 2) * max(0, 1 - ((2 * j) / nv - 1) ** 2); S.set(k, [x, y, (s ? -1 : 1) * (t * 0.42 * e ** 0.5 + 0.0015 * wob(x * 2, y * 2, ph + s * 3))]); }
    const D = (i, j, a, b) => { const p = lat(i, j), q = lat(a, b); return hypot(p[0] - q[0], p[1] - q[1]); }; const kb = 0.1 + (o.soft ?? 0);
    for (const s of [0, 1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = id(i, j, s), ln = (p, q, k, c) => { const b = id(p, q, s); if (s && a < F && b < F) return; S.link(a, b, D(i, j, p, q), k, c); }; if (i < nu) ln(i + 1, j, 1, 0.55); if (j < nv) ln(i, j + 1, 1, 0.55); if (i < nu && j < nv) { ln(i + 1, j + 1, 0.3, 0.12); S.link(id(i + 1, j, s), id(i, j + 1, s), D(i + 1, j, i, j + 1), 0.3, 0.12); faces.push(...(s ? [id(i, j, s), id(i, j + 1, s), id(i + 1, j + 1, s), id(i + 1, j, s)] : [id(i, j, s), id(i + 1, j, s), id(i + 1, j + 1, s), id(i, j + 1, s)])); } if (i < nu - 1) ln(i + 2, j, 0, kb); if (j < nv - 1) ln(i, j + 2, 0, kb); }
    for (const [x, y, dp] of o.tuft || []) { const i = round((x / w + 0.5) * nu), j = round((y / h + 0.5) * nv); S.link(id(i, j, 0), id(i, j, 1), max(0.004, t - dp * 2), 1, 0); S.link(id(i, j, 0), id(i, j, 1), max(0.004, t - dp * 2), 1, 0); }
    S.run(26, { it: 6, press: 0.0022, faces, vol: w * h * t * (o.round ? 0.42 : 0.5), damp: 0.8 }); S.faces = faces; if (BAG.size > 60) BAG.clear(); BAG.set(key, S); }
  // 保存した形を写して、置く場所になじませる
  const C = Object.create(Cloth.prototype); Object.assign(C, S, { x: S.x.slice(), o: S.x.slice() }); if (o.pose) for (let k = 0; k < C.n; k++) C.set(k, o.pose(C.get(k))); if (o.col) C.run(o.settle ?? 12, { it: 4, g: o.g ?? 0.0012, press: 0.0012, faces: S.faces, vol: w * h * t * (o.round ? 0.42 : 0.5) * 0.92, damp: 0.7, col: o.col });
  const g = new G(), pull = (s) => { const P = new Float64Array(F * 3); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = id(i, j, s) * 3, a = (j * W + i) * 3; P[a] = C.x[k]; P[a + 1] = C.x[k + 1]; P[a + 2] = C.x[k + 2]; } return P; }; const u0 = o.uv ?? 0; const emit = (P, a, b, s) => { const c = a + 1, b0 = g.p.length / 3; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const k = (j * c + i) * 3; g.v(P[k], P[k + 1], P[k + 2], 0, 0, 1, (i / a) * w + u0, (j / b) * h + u0 * 0.7); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = b0 + j * c + i; s ? g.q(k, k + c, k + c + 1, k + 1) : g.q(k, k + 1, k + c + 1, k + c); } }; const f = pull(0); emit(finer(f, nu, nv), nu * 2, nv * 2, 0); o.fine ? emit(finer(pull(1), nu, nv), nu * 2, nv * 2, 1) : emit(pull(1), nu, nv, 1); renorm(g); g.edge = rimOf(nu, nv).map((k) => [C.x[k * 3], C.x[k * 3 + 1], C.x[k * 3 + 2]]); return g;
}
// 袋の縁の玉縁
export const bagPipe = (g, r = 0.0045) => tube(g.edge.filter((_, k) => k % 1 === 0), r, 5, { closed: true });

// ---- 房 ----
// P:縁の点列 out(i)→垂れる向き。floor:これより下には行かず、床や座面の上へ寝る
export function fringe(P, dir, o = {}) {
  const R = rng((o.seed ?? 1) * 13 + 5), g = new G(), L = o.len ?? 0.06, r = o.r ?? 0.0022, gap = o.gap ?? 0.018; let acc = gap * 0.5; const lay = o.lay;
  for (let k = 0; k < P.length - 1; k++) { const a = P[k], b = P[k + 1], d = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); while (acc < d) { const t = acc / d, p = [0, 1, 2].map((j) => lerp(a[j], b[j], t)), D = typeof dir === 'function' ? dir(k, t) : dir, l = L * R.r(0.86, 1.1), sx = R.r(-0.22, 0.22), sz = R.r(-0.22, 0.22), Q = []; for (let s = 0; s <= 4; s++) { const e = s / 4, q = [p[0] + (D[0] + sx * e) * l * e, p[1] + D[1] * l * e - (o.hang ?? 0.4) * l * e * e, p[2] + (D[2] + sz * e) * l * e]; if (lay) q[1] = max(q[1], lay(q[0], q[2]) + r * 1.1); Q.push(q); } g.add(tube(Q, r, 4, { scale: (s) => (s < 0.16 ? 1.5 : 0.9 + 0.55 * s) })); acc += gap * R.r(0.9, 1.1); } acc -= d; } return g;
}
// 角の飾り房（クッションの角など）
export function tassel(p, D, L = 0.05, seed = 1) { const R = rng(seed * 7 + 1), g = new G(); g.add(sphere(0.006, 8).t(...p)); for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU, q = 0.006, w = [cos(a) * q, sin(a) * q * 0.6, sin(a) * q]; g.add(tube([p, [p[0] + D[0] * L * 0.4 + w[0], p[1] + D[1] * L * 0.4 + w[1], p[2] + D[2] * L * 0.4 + w[2]], [p[0] + D[0] * L * R.r(0.9, 1.1) + w[0] * 1.7, p[1] + D[1] * L * R.r(0.9, 1.1) + w[1] * 1.7, p[2] + D[2] * L + w[2] * 1.7]], 0.0018, 4)); } return g; }
