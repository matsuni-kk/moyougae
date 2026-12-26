import * as THREE from 'three';
import { G, box, cushion, piping, lathe, cyl, sphere, tube, rod, sweep, slab, sheet, loft, round2, rrect, ring, spline, rng, lerp, clamp, smooth, rad, TAU } from '../geo.js';
import { def, num, opt } from '../kit.js';

// 点だけ動かす。ゆるい絞りや傾きに使う（角の立ち方を変えたくないので法線は作り直さない）
export function bend(g, fn) { const p = g.p; for (let k = 0; k < p.length; k += 3) { const r = fn(p[k], p[k + 1], p[k + 2]); p[k] = r[0]; p[k + 1] = r[1]; p[k + 2] = r[2]; } return g; }
// 脚。4本をまとめて置く。kind: 先細り木脚 / 丸棒 / 角 / そり / 球 / 円柱。o.at に [[x,z]×4] を渡すと、丸や長円の天板でも内側に収まる
export function legs(b, kind, w, d, h, o = {}) {
  const s = o.slot || 'leg', x = w / 2 - (o.in ?? 0.07), z = d / 2 - (o.in ?? 0.07), sp = o.splay ?? 0.045, y1 = o.top ?? h;
  const at = o.at || [[-x, -z], [x, -z], [x, z], [-x, z]], four = (f) => at.forEach(([X, Z]) => { const l = Math.hypot(X, Z) || 1; f(X, Z, o.at ? (X / l) * 1.414 : Math.sign(X), o.at ? (Z / l) * 1.414 : Math.sign(Z)); });
  const wd = isWood(b, s), put = (g) => b.add(s, wd ? solid(g, 1, gr(b)) : g);
  if (kind === 'taper') four((X, Z, a, c) => { const A = [X + sp * a, 0, Z + sp * c], B = [X, y1, Z], L = Math.hypot(A[0] - B[0], y1, A[2] - B[2]), r0 = o.r0 ?? 0.011, r1 = o.r1 ?? 0.021; put(lathe([[0, 0], [r0 * 0.72, 0], [r0 * 0.96, r0 * 0.3], [lerp(r0, r1, 0.35), L * 0.3], [lerp(r0, r1, 0.8), L * 0.68], [r1, L * 0.93], [r1, L], [0, L]], 18).look(new THREE.Vector3(...A), new THREE.Vector3(...B))); });
  else if (kind === 'pin') four((X, Z, a, c) => put(rod([X + sp * 0.5 * a, 0, Z + sp * 0.5 * c], [X, y1, Z], 0.009, 0.009)));
  else if (kind === 'block') four((X, Z) => put(box(0.05, y1, 0.05, 0.006, { grain: 1 }).t(X, y1 / 2, Z)));
  else if (kind === 'sq') four((X, Z) => put(sqLeg(o.sw ?? 0.05, y1, Math.sign(X), Math.sign(Z)).t(X, 0, Z)));
  else if (kind === 'blade') four((X, Z, a) => b.add(s, bend(box(0.036, y1, 0.007, 0.0015, { grain: 1, seg: 1 }).t(0, y1 / 2, 0), (p, q, r) => [X + p + sp * 0.8 * Math.sign(a) * (1 - q / y1), q, Z + r]), box(0.05, 0.004, 0.04, 0.001, { seg: 1 }).t(X, y1 - 0.004, Z)));
  else if (kind === 'ball') four((X, Z) => put(sphere(h * 0.5, 22).t(X, h * 0.5, Z)));
  else if (kind === 'drum') four((X, Z, a, c) => put(cyl(o.R ?? 0.05, o.R ?? 0.05, y1, 0.006).t(X - 0.01 * Math.sign(a), 0, Z - 0.01 * Math.sign(c))));
  else if (kind === 'sled') for (const a of [0, 1]) { const A = at[a ? 1 : 0], B = at[a ? 2 : 3], p = round2([[0, y1], [0, 0.011, 0.04], [1, 0.011, 0.04], [1, y1]].map((q) => [q[0] * (B[1] - A[1]), q[1], q[2]]), false, 6).map((q) => [A[0], q[1], A[1] + q[0]]); b.add(s, tube(p, 0.011, 10)); }
  else if (kind === 'hair') four((X, Z, a, c) => { // 1本の棒を底で折り返した形。曲げの中心を棒の太さぶん上げて、底がちょうど床に触れる
    const r = 0.0055, R = 0.012, cy = R + r, hw = 0.046, f = Math.atan((hw - R) / (y1 - cy)), L = (y1 - cy + R * Math.sin(f)) / Math.cos(f), l = Math.hypot(a, c) || 1, tx = -c / l, tz = a / l, q = [[-R * Math.cos(f) - L * Math.sin(f), y1]]; for (let k = 0; k <= 8; k++) { const t = lerp(Math.PI + f, TAU - f, k / 8); q.push([R * Math.cos(t), cy + R * Math.sin(t)]); } q.push([-q[0][0], y1]);
    b.add(s, tube(q.map((e) => { const k = sp * (1 - e[1] / y1); return [X + a * k + e[0] * tx, e[1], Z + c * k + e[0] * tz]; }), r, 8), box(0.12, 0.003, 0.03, 0.001, { seg: 1 }).ry(-Math.atan2(tz, tx)).t(X, y1 - 0.0025, Z)); });
}
export const LEG = { taper: '先細り', pin: '丸棒', block: '角', ball: '玉', drum: '円柱', sled: 'そり', hair: 'ヘアピン', sq: '角すぼみ', blade: '薄板' };
export const pick = (o, ...k) => Object.fromEntries(k.map((x) => [x, o[x]]));
// 内側2面だけを下へ絞った角脚（外側の稜線は垂直のまま。指物の脚の作り）
export function sqLeg(w, h, a = 1, c = 1, k = 0.62) { return bend(box(w, h, w, 0.004, { grain: 1, div: [1, 3, 1] }).t(0, h / 2, 0), (x, y, z) => { const q = lerp(k, 1, smooth(0, 0.86, y / h)); return [a * (w / 2 - (w / 2 - x * a) * q), y, c * (w / 2 - (w / 2 - z * c) * q)]; }); }

// ---- 木工 ----
// 木目用の乱数。質感を変えても形が変わらないよう、形の乱数とは分ける
export const gr = (b) => (b._gr ||= b.R ? b.R.fork(5) : rng(9));
export const isWood = (b, s) => ['wood', 'bark'].includes(b.look?.[s]?.k);
// 木のかたまりから切り出したように木目を通す。上面・側面はつながり、切り口には年輪の筋が斜めに出る。ax:木目の向き th:板の厚みの向き
export function solid(g, ax, R, o = {}) {
  const bb = g.bbox(), S = bb.max.map((x, k) => x - bb.min[k]), q = [0, 1, 2].filter((k) => k !== ax), th = o.th ?? (S[q[0]] < S[q[1]] ? q[0] : q[1]), fa = q[0] === th ? q[1] : q[0], du = o.du ?? R() * 3, dv = o.dv ?? R() * 3, s = o.s ?? (R() < 0.5 ? -1 : 1) * R.r(0.5, 1.2);
  for (let k = 0, j = 0; k < g.p.length; k += 3, j += 2) { g.u[j] = g.p[k + ax] + du; g.u[j + 1] = g.p[k + fa] + s * (g.p[k + th] - bb.max[th]) + dv; } return g;
}
export const lumber = (b, s, g, ax, o) => { if (isWood(b, s)) solid(g, ax, gr(b), o); b.add(s, g); return g; };
// 角材・板。いちばん多く使うので短い名前にする
export const bar = (b, s, w, h, d, x, y, z, ax, o = {}) => lumber(b, s, box(w, h, d, o.r ?? 0.003, { grain: ax, seg: o.seg ?? 2 }).t(x, y, z), ax, o);
// 部位の色を質感に合わせる。木の色のまま大理石になる、灰色の木になる、などを防ぐ（使う人が選んだ色は変えない）
const FIT = { marble: 'stone', terrazzo: 'stone', concrete: 'stone', metal: 'metal', brushed: 'metal', wood: 'wood', rattan: 'wood', cane: 'wood' }, KEEP = { stone: ['pot', 'stone'], metal: ['metal', 'dark'], wood: ['wood', 'wood2', 'dark'] };
export function fitRole(b, slots) { const C = b.theme?.c; if (!C) return; for (const [n, s] of Object.entries(slots)) { const l = b.look?.[n], t = FIT[l?.k]; if (!t || s.color || KEEP[t].includes(s.role)) continue; const now = [C[s.role]].flat(), to = [C[t]].flat(); if (now.includes(l.c)) l.c = to[now.indexOf(l.c) % to.length]; } }
export const defw = (id, d) => { const f = d.build; d.build = (b, P, R) => { fitRole(b, d.slots); f(b, P, R); }; def(id, d); };

const outN = (p) => { const n = p.length, e = (s, t) => { const x = t[0] - s[0], z = t[1] - s[1], l = Math.hypot(x, z) || 1; return [z / l, -x / l]; }; return p.map((q, k) => { const u = e(p[(k - 1 + n) % n], q), v = e(q, p[(k + 1) % n]), s = [u[0] + v[0], u[1] + v[1]], l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l]; }); };
const area2 = (p) => p.reduce((a, q, k) => { const r = p[(k + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0);
const half = (p, z, s) => { const o = []; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length], da = (a[1] - z) * s, db = (b[1] - z) * s; if (da >= 0) o.push(a); if (da * db < 0) { const t = da / (da - db); o.push([lerp(a[0], b[0], t), z]); } } return o; };
// 板。f:輪郭（点の列、または「内側へ寄せる量→点の列」）。上は丸めの面取り、下は under:[奥行,高さ] で斜めに削いで薄く見せる。
// wood なら n 枚のはぎ合わせにし、1枚ごとに木目をずらして木口まで通す
export function board(f, h, o = {}) {
  if (Array.isArray(f)) { const p = area2(f) < 0 ? f.slice().reverse() : f, N = outN(p); f = (i) => p.map((q, k) => [q[0] - N[k][0] * i, q[1] - N[k][1] * i]); } else if (area2(f(0)) < 0) { const f0 = f; f = (i) => f0(i).slice().reverse(); }
  const P = f(0), N = outN(P), n = P.length, g = new G(), R = o.R || rng(3), bt = Math.min(o.top ?? 0.003, h * 0.5), un = o.under, bb = Math.min(o.bottom ?? 0.0025, h * 0.5), seg = o.seg ?? 3;
  const pr = round2([[-(un ? un[0] : 0) - 0.05, 0], ...(un ? [[-un[0], 0, 0.003], [0, un[1], 0.004]] : [[0, 0, bb]]), [0, h, bt], [-0.05, h]], false, seg), sN = pr.slice(1).map((q, k) => { const x = q[0] - pr[k][0], y = q[1] - pr[k][1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; });
  const rows = []; for (let k = 1; k < pr.length - 1; k++) { const a = sN[k - 1], c = sN[k], m = Math.hypot(pr[k + 1][0] - pr[k][0], pr[k + 1][1] - pr[k][1]) < 1e-7; if (m) continue; if (a[0] * c[0] + a[1] * c[1] < 0.8) rows.push([-pr[k][0], pr[k][1], a, 1], [-pr[k][0], pr[k][1], c, 0]); else { const s = [a[0] + c[0], a[1] + c[1]], l = Math.hypot(...s) || 1; rows.push([-pr[k][0], pr[k][1], [s[0] / l, s[1] / l], 0]); } }
  const zs = P.map((q) => q[1]), z0 = Math.min(...zs), z1 = Math.max(...zs), m = o.wood ? Math.max(1, o.n ?? Math.round((z1 - z0) / 0.13)) : 1, cut = [z0 - 1]; for (let k = 1; k < m; k++) cut.push(lerp(z0, z1, (k + (R() - 0.5) * 0.35) / m)); cut.push(z1 + 1); const pl = cut.slice(1).map(() => [R() * 4, R() * 4, (R() < 0.5 ? -1 : 1) * R.r(0.5, 1.2)]), of = (z) => { let k = 0; while (k < m - 1 && z > cut[k + 1]) k++; return k; };
  const uv = (x, y, z, k, c) => (o.wood ? [x + pl[k][0], z + pl[k][1] + pl[k][2] * (y - h)] : c == null ? [x, z] : [c, y]); const E = []; let cum = 0; for (let k = 0; k < n; k++) { const a = P[k], q = P[(k + 1) % n], ts = [0, 1]; for (let j = 1; j < m; j++) if ((a[1] - cut[j]) * (q[1] - cut[j]) < 0) ts.push((cut[j] - a[1]) / (q[1] - a[1])); ts.sort((x, y) => x - y); const l = Math.hypot(q[0] - a[0], q[1] - a[1]); for (let j = 0; j < ts.length - 1; j++) E.push([k, ts[j], ts[j + 1], of(lerp(a[1], q[1], (ts[j] + ts[j + 1]) / 2)), cum + l * ts[j], cum + l * ts[j + 1]]); cum += l; }
  const pts = rows.map((r) => f(r[0])), W = rows.length; for (const [k, t0, t1, s, c0, c1] of E) { const b0 = g.p.length / 3, k1 = (k + 1) % n; for (let r = 0; r < W; r++) for (const [t, c] of [[t0, c0], [t1, c1]]) { const A = pts[r][k], B = pts[r][k1], x = lerp(A[0], B[0], t), z = lerp(A[1], B[1], t), nx = lerp(N[k][0], N[k1][0], t), nz = lerp(N[k][1], N[k1][1], t), l = Math.hypot(nx, nz) || 1, [nh, ny] = rows[r][2], w = uv(x, rows[r][1], z, s, c); g.v(x, rows[r][1], z, (nx / l) * nh, ny, (nz / l) * nh, w[0], w[1]); } for (let r = 0; r < W - 1; r++) { if (rows[r][3]) continue; const a = b0 + r * 2; g.q(a, a + 2, a + 3, a + 1); } }
  for (const [r, sg] of [[W - 1, 1], [0, -1]]) for (let k = 0; k < m; k++) { let p = pts[r]; if (m > 1) { p = half(p, cut[k], 1); p = half(p, cut[k + 1], -1); } if (p.length < 3) continue; const y = rows[r][1], b0 = g.p.length / 3, T = THREE.ShapeUtils.triangulateShape(p.map((q) => new THREE.Vector2(q[0], q[1])), []); for (const q of p) { const w = uv(q[0], y, q[1], k); g.v(q[0], y, q[1], 0, sg, 0, w[0], w[1]); } for (const t of T) sg > 0 ? g.tri(b0 + t[0], b0 + t[2], b0 + t[1]) : g.tri(b0 + t[0], b0 + t[1], b0 + t[2]); }
  return g;
}
// 部位の質感に合わせた板。y は下面の高さ
export const deck = (b, s, f, h, y, o = {}) => b.add(s, board(f, h, { ...o, wood: isWood(b, s), R: gr(b) }).t(o.x || 0, y, o.z || 0));
export const rectF = (w, d, r = 0.004, seg = 4) => (i) => rrect(w - i * 2, d - i * 2, Math.max(4e-4, r - i), seg);
// 輪郭の内側に4本の脚を置く位置。中心から角（±w,±d）へ伸ばした線が輪郭と交わる所から inset だけ戻す
export function legAt(pts, w, d, inset) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => { const dx = a * w, dz = c * d, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; let t = 1e9; for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length], ex = q[0] - p[0], ez = q[1] - p[1], D = ux * ez - uz * ex; if (Math.abs(D) < 1e-12) continue; const s = (p[0] * ez - p[1] * ex) / D, r = (p[0] * uz - p[1] * ux) / D; if (s > 0 && r >= -1e-6 && r <= 1 + 1e-6) t = Math.min(t, s); } t -= inset; return [ux * t, uz * t]; }); }
// 縦に押し出した柱。pts は xz の輪郭（反時計回り）。面取りなしで軽い。本・レコード・小さな部品に使う
export function prism(pts, y0, y1, o = {}) {
  if (area2(pts) < 0) pts = pts.slice().reverse(); const g = new G(), n = pts.length, cr = Math.cos(rad(o.crease ?? 40)), e = pts.map((p, k) => { const q = pts[(k + 1) % n], x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z) || 1; return [z / l, -x / l, l]; }); let c = 0;
  for (let k = 0; k < n; k++) { const p = pts[k], q = pts[(k + 1) % n], m = e[k], a = e[(k - 1 + n) % n], d = e[(k + 1) % n], bl = (s) => { if (s[0] * m[0] + s[1] * m[1] < cr) return m; const x = s[0] + m[0], z = s[1] + m[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; }, na = bl(a), nb = bl(d), i = g.v(p[0], y0, p[1], na[0], 0, na[1], c, y0); g.v(q[0], y0, q[1], nb[0], 0, nb[1], c + m[2], y0); g.v(q[0], y1, q[1], nb[0], 0, nb[1], c + m[2], y1); g.v(p[0], y1, p[1], na[0], 0, na[1], c, y1); g.q(i, i + 3, i + 2, i + 1); c += m[2]; }
  const T = THREE.ShapeUtils.triangulateShape(pts.map((q) => new THREE.Vector2(q[0], q[1])), []); for (const [y, s] of [[y1, 1], [y0, -1]]) { if (o.cap === s * -1) continue; const b0 = g.p.length / 3; for (const q of pts) g.v(q[0], y, q[1], 0, s, 0, q[0], q[1]); for (const t of T) s > 0 ? g.tri(b0 + t[0], b0 + t[2], b0 + t[1]) : g.tri(b0 + t[0], b0 + t[1], b0 + t[2]); } return g;
}
// 前を向いた板（扉・前板）。輪郭は xy。前面が z=0、厚みは奥へ
export const face = (o, t, bev = 0.0015, q = {}) => board(typeof o === 'function' ? (i) => o(i).map((p) => [p[0], -p[1]]) : o.map((p) => [p[0], -p[1]]), t, { top: bev, bottom: 0.0008, seg: 2, ...q }).rx(Math.PI / 2).t(0, 0, -t);
// 引き出し・扉の前板。cut:上の縁に指をかける切り欠き。lay に同じ値を渡すと、並んだ前板の木目が1枚の板のようにつながる
export function front(b, s, x, y, z, w, h, o = {}) { const t = o.t ?? 0.018, r = o.r ?? 0.0018, c = Math.min(o.cw ?? 0.045, w * 0.3), e = (i) => Math.max(4e-4, r - i), q = o.cut ? (i) => round2([[-w / 2 + i, -h / 2 + i, e(i)], [w / 2 - i, -h / 2 + i, e(i)], [w / 2 - i, h / 2 - i, e(i)], [c + 0.012 + i * 0.7, h / 2 - i, 0.006], [c + i * 0.7, h / 2 - 0.019 - i, 0.014], [-c - i * 0.7, h / 2 - 0.019 - i, 0.014], [-c - 0.012 - i * 0.7, h / 2 - i, 0.006], [-w / 2 + i, h / 2 - i, e(i)]], true, 4) : (i) => rrect(w - i * 2, h - i * 2, e(i), 2); const g = face(q, t, o.bev ?? 0.0015).t(x, y, z); return lumber(b, s, g, o.ax ?? 0, { th: 2, ...(o.lay || {}) }); }
export const lay = (b) => { const R = gr(b); return { du: R() * 3, dv: R() * 3, s: R.r(0.4, 1) }; };
// 取っ手。前（+z）を向き、(x,y,z) が前板の面
export const PULL = { ball: '玉', bar: '棒', cut: '切り欠き', ring: '輪', cup: '半月', tab: 'つまみ板' };
export function pull(b, s, kind, x, y, z, o = {}) {
  const T = (g) => g.t(x, y, z), k = o.k ?? 1; if (kind === 'ball') b.add(s, T(lathe([[0, 0], [0.0085, 0], [0.0085, 0.0016], [0.0046, 0.003], [0.004, 0.0095], [0.0062, 0.0125], [0.0116, 0.0165], [0.0132, 0.0212], [0.0112, 0.0258], [0.0056, 0.0286], [0, 0.0292]].map((p) => [p[0] * k, p[1] * k]), 20, { crease: 50 }).rx(Math.PI / 2)));
  else if (kind === 'bar') { const L = (o.L ?? 0.11) / 2, g = new G(); g.add(tube([[-L, 0, 0.024], [L, 0, 0.024]], 0.0048, 10)); for (const e of [-1, 1]) g.add(sphere(0.0048, 10).t(e * L, 0, 0.024), cyl(0.0062, 0.0062, 0.0014, 0.0004, 12).rx(Math.PI / 2).t(e * L * 0.74, 0, 0), cyl(0.0034, 0.0034, 0.024, 0.0004, 10).rx(Math.PI / 2).t(e * L * 0.74, 0, 0)); b.add(s, T(o.v ? g.rz(Math.PI / 2) : g)); }
  else if (kind === 'ring') { b.add(s, T(cyl(0.0125 * k, 0.0115 * k, 0.0026, 0.0008, 20).rx(Math.PI / 2)), T(sphere(0.0042, 12).t(0, 0.003, 0.0055)), T(tube(ring(0.0165 * k, 28).map((p) => [p[0], p[1] - 0.0145 * k, 0.0065 + 0.002 * (p[1] / 0.0165)]), 0.0022 * k, 7, { closed: true }))); }
  else if (kind === 'cup') { const W = 0.036 * k, H = 0.024 * k, D = 0.021; b.add(s, T(sheet((u, v) => { const a = Math.PI * (1 - u), e = v * Math.PI * 0.5; return [Math.cos(a) * W * Math.cos(e) ** 0.7, Math.sin(a) * H * Math.cos(e) ** 0.7, 0.001 + D * Math.sin(e)]; }, 18, 7, 0.0016, 0.1, 0.03)), T(box(W * 2 + 0.012, 0.004, 0.002, 0.0008, { seg: 1 }).t(0, 0.001, 0.001))); }
  else if (kind === 'tab') { b.add(s, T(sweep([[0, 0.012, 0.0016], [0, 0.002, 0.0016], [0, -0.006, 0.006], [0, -0.013, 0.018], [0, -0.013, 0.026]], rrect(0.0022, 0.034 * k, 0.0008, 2), { up: [0, 0, 1] })), T(cyl(0.003, 0.0026, 0.0014, 0.0005, 10).rx(Math.PI / 2).t(-0.009, 0.006, 0.0024)), T(cyl(0.003, 0.0026, 0.0014, 0.0005, 10).rx(Math.PI / 2).t(0.009, 0.006, 0.0024))); }
  else if (kind === 'drop') { const W = 0.034 * k; for (const e of [-1, 1]) b.add(s, T(lathe([[0, 0], [0.0125, 0], [0.0115, 0.0016], [0.005, 0.0028], [0.0045, 0.008], [0.0062, 0.0095], [0, 0.012]], 14, { crease: 50 }).rx(Math.PI / 2).t(e * W, 0, 0))); b.add(s, T(tube(spline([[-W, -0.001, 0.007], [-W * 1.06, -0.012, 0.0095], [-W * 0.72, -0.023, 0.0105], [0, -0.0245, 0.0115], [W * 0.72, -0.023, 0.0105], [W * 1.06, -0.012, 0.0095], [W, -0.001, 0.007]], 18), 0.0027 * k, 7, { scale: (t) => 0.75 + 0.55 * Math.sin(Math.PI * t) }))); }
}
export { G, box, cushion, piping, lathe, cyl, sphere, tube, rod, sweep, slab, sheet, loft, round2, rrect, ring, spline, rng, lerp, clamp, smooth, rad, TAU, def, num, opt };
