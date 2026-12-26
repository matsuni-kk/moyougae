// 形を作る道具。単位はメートル。どの面にも「実寸のUV」を持たせ、質感の細かさを全家具でそろえる。
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rad = (d) => (d * Math.PI) / 180;

export function rng(seed) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 4; i++) f();
  f.r = (a, b) => a + (b - a) * f();
  f.i = (a, b) => Math.floor(f.r(a, b + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  f.fork = (k) => rng((seed * 31 + k * 7919 + 17) | 0);
  return f;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _v = /* @__PURE__ */ V(), _m = /* @__PURE__ */ new THREE.Matrix4(), _n3 = /* @__PURE__ */ new THREE.Matrix3();

export class G {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, v) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); return this.p.length / 3 - 1; }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); return this; }
  tri(a, b, c) { this.i.push(a, b, c); return this; }
  add(...gs) {
    for (const g of gs) {
      const o = this.p.length / 3;
      for (let k = 0; k < g.p.length; k++) { this.p.push(g.p[k]); this.n.push(g.n[k]); }
      for (let k = 0; k < g.u.length; k++) this.u.push(g.u[k]);
      for (let k = 0; k < g.i.length; k++) this.i.push(g.i[k] + o);
    }
    return this;
  }
  clone() { return new G().add(this); }
  m(mat) {
    _n3.getNormalMatrix(mat);
    for (let k = 0; k < this.p.length; k += 3) {
      _v.set(this.p[k], this.p[k + 1], this.p[k + 2]).applyMatrix4(mat); this.p[k] = _v.x; this.p[k + 1] = _v.y; this.p[k + 2] = _v.z;
      _v.set(this.n[k], this.n[k + 1], this.n[k + 2]).applyMatrix3(_n3).normalize(); this.n[k] = _v.x; this.n[k + 1] = _v.y; this.n[k + 2] = _v.z;
    }
    if (mat.determinant() < 0) for (let k = 0; k < this.i.length; k += 3) { const t = this.i[k]; this.i[k] = this.i[k + 1]; this.i[k + 1] = t; }
    return this;
  }
  t(x = 0, y = 0, z = 0) { for (let k = 0; k < this.p.length; k += 3) { this.p[k] += x; this.p[k + 1] += y; this.p[k + 2] += z; } return this; }
  rx(a) { return this.m(_m.makeRotationX(a)); }
  ry(a) { return this.m(_m.makeRotationY(a)); }
  rz(a) { return this.m(_m.makeRotationZ(a)); }
  s(x, y = x, z = x) { return this.m(_m.makeScale(x, y, z)); }
  look(from, to) { // +Yを from→to へ向ける
    const d = V().subVectors(to, from).normalize(); const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
    return this.m(new THREE.Matrix4().compose(from.clone(), q, V(1, 1, 1)));
  }
  uv(du, dv, sc = 1) { for (let k = 0; k < this.u.length; k += 2) { this.u[k] = this.u[k] * sc + du; this.u[k + 1] = this.u[k + 1] * sc + dv; } return this; }
  map(fn, weld = 1e-4) { // 頂点を動かして法線を作り直す
    for (let k = 0; k < this.p.length; k += 3) { const r = fn(this.p[k], this.p[k + 1], this.p[k + 2]); this.p[k] = r[0]; this.p[k + 1] = r[1]; this.p[k + 2] = r[2]; }
    return this.renormal(weld);
  }
  renormal(weld = 1e-4) {
    const key = (k) => `${Math.round(this.p[k * 3] / weld)},${Math.round(this.p[k * 3 + 1] / weld)},${Math.round(this.p[k * 3 + 2] / weld)}`;
    const N = this.p.length / 3, ids = new Array(N), acc = new Map(); for (let k = 0; k < N; k++) { const s = key(k); if (!acc.has(s)) acc.set(s, [0, 0, 0]); ids[k] = acc.get(s); }
    const P = this.p;
    for (let k = 0; k < this.i.length; k += 3) {
      const a = this.i[k] * 3, b = this.i[k + 1] * 3, c = this.i[k + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const j of [a, b, c]) { const t = ids[j / 3]; t[0] += nx; t[1] += ny; t[2] += nz; }
    }
    for (let k = 0; k < N; k++) { const t = ids[k], l = Math.hypot(t[0], t[1], t[2]) || 1; this.n[k * 3] = t[0] / l; this.n[k * 3 + 1] = t[1] / l; this.n[k * 3 + 2] = t[2] / l; }
    return this;
  }
  bbox() { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let k = 0; k < this.p.length; k++) { const c = k % 3; a[c] = Math.min(a[c], this.p[k]); b[c] = Math.max(b[c], this.p[k]); } return { min: a, max: b }; }
  toBuffer() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}

export function fromBuffer(bg) {
  const g = new G(), P = bg.attributes.position, N = bg.attributes.normal, U = bg.attributes.uv;
  for (let k = 0; k < P.count; k++) g.v(P.getX(k), P.getY(k), P.getZ(k), N.getX(k), N.getY(k), N.getZ(k), U ? U.getX(k) : 0, U ? U.getY(k) : 0);
  if (bg.index) for (let k = 0; k < bg.index.count; k++) g.i.push(bg.index.getX(k)); else for (let k = 0; k < P.count; k++) g.i.push(k);
  return g;
}

// 角を丸めた箱。中心が原点。grain は木目の向き（0:x 1:y 2:z）。
export function box(w, h, d, r = 0.008, o = {}) {
  const S = [w, h, d], half = S.map((x) => x / 2); r = Math.min(r, ...half.map((x) => x * 0.999)); const seg = o.seg ?? (r > 0.03 ? 5 : 2), div = o.div || [1, 1, 1];
  const grain = o.grain ?? S.indexOf(Math.max(...S)); const g = new G();
  const line = (ax) => { const a = half[ax] - r, L = []; for (let k = seg; k >= 1; k--) L.push(-a - r * Math.tan((k / seg) * Math.PI / 4)); for (let k = 0; k <= div[ax]; k++) L.push(lerp(-a, a, k / div[ax])); for (let k = 1; k <= seg; k++) L.push(a + r * Math.tan((k / seg) * Math.PI / 4)); return L; };
  const lines = [line(0), line(1), line(2)];
  for (let c = 0; c < 3; c++) for (const sg of [1, -1]) {
    const a = (c + 1) % 3, b = (c + 2) % 3, A = lines[a], B = lines[b], base = g.p.length / 3, nA = A.length, nB = B.length;
    for (let j = 0; j < nB; j++) for (let i = 0; i < nA; i++) {
      const q = [0, 0, 0]; q[a] = A[i]; q[b] = B[j]; q[c] = sg * half[c];
      const inn = q.map((x, k) => clamp(x, -(half[k] - r), half[k] - r)); const dv = q.map((x, k) => x - inn[k]); const l = Math.hypot(...dv) || 1; const n = dv.map((x) => x / l);
      const pos = inn.map((x, k) => x + n[k] * r); let u, v; if (grain === b) { u = q[b]; v = q[a]; } else { u = q[a]; v = q[b]; }
      g.v(pos[0], pos[1], pos[2], n[0], n[1], n[2], u + sg * 0.137 * (c + 1), v + 0.21 * c);
    }
    for (let j = 0; j < nB - 1; j++) for (let i = 0; i < nA - 1; i++) { const k = base + j * nA + i; if (sg > 0) g.q(k, k + 1, k + 1 + nA, k + nA); else g.q(k, k + nA, k + 1 + nA, k + 1); }
  }
  return g;
}

// 折れ線の角を丸める。[x,y,r] の配列 → [x,y] の配列
export function round2(pts, closed = false, seg = 5) {
  const out = [], n = pts.length;
  for (let k = 0; k < n; k++) {
    const p = pts[k], r = p[2] || 0; if (!r || (!closed && (k === 0 || k === n - 1))) { out.push([p[0], p[1]]); continue; }
    const a = pts[(k - 1 + n) % n], b = pts[(k + 1) % n]; let ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
    const ang = Math.acos(clamp(ax * bx + ay * by, -1, 1)), t = Math.min(r / Math.tan(ang / 2), la * 0.499, lb * 0.499);
    for (let s = 0; s <= seg; s++) { const q = s / seg, x0 = p[0] + ax * t * (1 - q), y0 = p[1] + ay * t * (1 - q), x1 = p[0] + bx * t * q, y1 = p[1] + by * t * q; out.push([lerp(x0, x1, q), lerp(y0, y1, q)]); }
  }
  return out;
}

export function spline(pts, n = 24, closed = false) { // Catmull-Rom。次元は問わない
  const D = pts[0].length, L = pts.length, out = [], segs = closed ? L : L - 1, at = (k) => (closed ? pts[(k + L) % L] : pts[clamp(k, 0, L - 1)]);
  const total = closed ? n : n + 1;
  for (let s = 0; s < total; s++) { const f = (s / n) * segs, k = Math.min(Math.floor(f), segs - 1), t = f - k, p0 = at(k - 1), p1 = at(k), p2 = at(k + 1), p3 = at(k + 2), q = []; for (let d = 0; d < D; d++) q.push(0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t)); out.push(q); }
  return out;
}

// 回転体。profile は [半径,高さ] を下から上へ（内側へ折り返してもよい）
export function lathe(profile, seg = 40, o = {}) {
  const g = new G(), P = profile, crease = Math.cos(rad(o.crease ?? 38)); const nrm = []; for (let k = 0; k < P.length - 1; k++) { const dx = P[k + 1][0] - P[k][0], dy = P[k + 1][1] - P[k][1], l = Math.hypot(dx, dy) || 1; nrm.push([dy / l, -dx / l]); }
  let len = 0; const rows = []; const R = o.shape;
  for (let k = 0; k < P.length; k++) {
    if (k) len += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); const a = nrm[k - 1], b = nrm[k];
    if (a && b && a[0] * b[0] + a[1] * b[1] < crease) { rows.push([P[k], a, len, true]); rows.push([P[k], b, len, false]); }
    else { const s = a && b ? [a[0] + b[0], a[1] + b[1]] : a || b, l = Math.hypot(...s) || 1; rows.push([P[k], [s[0] / l, s[1] / l], len, false]); }
  }
  const meanR = Math.max(...P.map((p) => p[0]));
  for (const [p, n, l] of rows) for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU, c = Math.cos(a), d = Math.sin(a), k = R ? R(a, p[1]) : 1; g.v(p[0] * c * k, p[1], p[0] * d * k, n[0] * c, n[1], n[0] * d, o.flip ? l : (s / seg) * TAU * meanR, o.flip ? (s / seg) * TAU * meanR : l); }
  const w = seg + 1; for (let k = 0; k < rows.length - 1; k++) { if (rows[k][3]) continue; for (let s = 0; s < seg; s++) { const a = k * w + s; g.q(a, a + w, a + w + 1, a + 1); } }
  if (R) g.renormal();
  return g;
}
export const cyl = (r0, r1, h, bev = 0.004, seg = 28) => lathe(round2([[0, 0], [r0, 0, bev], [r1, h, bev], [0, h]], false, 3), seg);
export function sphere(r, seg = 32, cut = 0) { const p = [], n = Math.round(seg / 2); for (let k = 0; k <= n; k++) { const a = lerp(-Math.PI / 2 + cut, Math.PI / 2, k / n); p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r]); } return lathe(p, seg, { crease: 80 }); }

// 断面を道筋に沿って押し出す。path:[[x,y,z],..] section:[[a,b],..]
export function sweep(path, section, o = {}) {
  const g = new G(), P = path.map((p) => V(p[0], p[1], p[2])), n = P.length, closed = !!o.closed, m = section.length, crease = Math.cos(rad(o.crease ?? 40));
  const T = P.map((p, k) => { const a = closed ? P[(k - 1 + n) % n] : P[Math.max(k - 1, 0)], b = closed ? P[(k + 1) % n] : P[Math.min(k + 1, n - 1)]; return V().subVectors(b, a).normalize(); });
  let N = o.up ? V(...o.up) : Math.abs(T[0].y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0); N.addScaledVector(T[0], -N.dot(T[0])).normalize(); const F = [];
  for (let k = 0; k < n; k++) { if (k) { const q = new THREE.Quaternion().setFromUnitVectors(T[k - 1], T[k]); N = N.clone().applyQuaternion(q); N.addScaledVector(T[k], -N.dot(T[k])).normalize(); } F.push([N.clone(), V().crossVectors(T[k], N)]); }
  // 断面の法線（角は分ける）
  const cols = []; let per = 0; for (let j = 0; j <= m; j++) { const p = section[j % m], a = section[(j - 1 + m) % m], b = section[(j + 1) % m]; if (j) per += Math.hypot(p[0] - a[0], p[1] - a[1]); const e = (s, t) => { const dx = t[0] - s[0], dy = t[1] - s[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; }; const na = e(a, p), nb = e(p, b); if (na[0] * nb[0] + na[1] * nb[1] < crease) { if (j) cols.push([p, na, per, 1]); if (j < m) cols.push([p, nb, per, 0]); } else { const s = [na[0] + nb[0], na[1] + nb[1]], l = Math.hypot(...s) || 1; cols.push([p, [s[0] / l, s[1] / l], per, 0]); } }
  let len = 0; const rows = closed ? n + 1 : n, w = cols.length;
  for (let k = 0; k < rows; k++) { const kk = k % n; if (k) len += P[kk].distanceTo(P[(k - 1) % n]); const sc = o.scale ? o.scale(k / (rows - 1)) : 1, sx = Array.isArray(sc) ? sc[0] : sc, sy = Array.isArray(sc) ? sc[1] : sc; const [A, B] = F[kk]; for (const [p, nn, u] of cols) { const x = p[0] * sx, y = p[1] * sy; g.v(P[kk].x + A.x * x + B.x * y, P[kk].y + A.y * x + B.y * y, P[kk].z + A.z * x + B.z * y, A.x * nn[0] + B.x * nn[1], A.y * nn[0] + B.y * nn[1], A.z * nn[0] + B.z * nn[1], len, u); } }
  for (let k = 0; k < rows - 1; k++) for (let j = 0; j < w - 1; j++) { if (cols[j][3]) continue; const a = k * w + j; g.q(a, a + 1, a + w + 1, a + w); }
  if (!closed && o.caps !== false) for (const e of [0, 1]) { const k = e ? n - 1 : 0, b = g.p.length / 3, t = T[k], s = e ? 1 : -1, row = k * w; for (let j = 0; j < w; j++) { const q = (row + j) * 3; g.v(g.p[q], g.p[q + 1], g.p[q + 2], t.x * s, t.y * s, t.z * s, cols[j][0][0], cols[j][0][1]); } for (let j = 1; j < w - 1; j++) e ? g.tri(b, b + j, b + j + 1) : g.tri(b, b + j + 1, b + j); }
  return g;
}
export const ring = (r, n = 10, ry = r) => Array.from({ length: n }, (_, k) => [Math.cos((k / n) * TAU) * r, Math.sin((k / n) * TAU) * ry]);
export const tube = (path, r = 0.01, n = 10, o = {}) => sweep(path, ring(r, n), { crease: 80, ...o });
export const rod = (a, b, r0, r1 = r0, seg = 16) => cyl(r0, r1, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.min(r0, r1) * 0.35, seg).look(V(...a), V(...b));
export const rrect = (w, d, r, seg = 6) => round2([[-w / 2, -d / 2, r], [w / 2, -d / 2, r], [w / 2, d / 2, r], [-w / 2, d / 2, r]], true, seg);

// 輪郭（xz平面、反時計回り）に厚みと面取りをつける。上面が y=h、下面が y=0
export function slab(pts, h, bev = 0.006, o = {}) {
  const g = new G(), n = pts.length; let area = 0; for (let k = 0; k < n; k++) { const a = pts[k], b = pts[(k + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } if (area < 0) pts = pts.slice().reverse();
  const N = pts.map((p, k) => { const a = pts[(k - 1 + n) % n], b = pts[(k + 1) % n], e = (s, t) => { const dx = t[0] - s[0], dz = t[1] - s[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; }; const u = e(a, p), v = e(p, b), s = [u[0] + v[0], u[1] + v[1]], l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l]; });
  const bs = o.seg || 4, bt = Math.min(o.top ?? bev, h * 0.95), bb = Math.min(o.bottom ?? bev, Math.max(0, h - bt)), rows = []; for (let k = 0; k <= bs; k++) { const a = (k / bs) * Math.PI / 2; rows.push([bb * (1 - Math.sin(a)), bb * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a)]); } for (let k = 0; k <= bs; k++) { const a = (k / bs) * Math.PI / 2; rows.push([bt * (1 - Math.cos(a)), h - bt + bt * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  const w = n + 1; const cum = [0]; for (let k = 1; k <= n; k++) cum.push(cum[k - 1] + Math.hypot(pts[k % n][0] - pts[k - 1][0], pts[k % n][1] - pts[k - 1][1]));
  for (const [ins, y, nh, ny] of rows) for (let k = 0; k <= n; k++) { const p = pts[k % n], m = N[k % n]; g.v(p[0] - m[0] * ins, y, p[1] - m[1] * ins, m[0] * nh, ny, m[1] * nh, cum[k], y); }
  for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < n; k++) { const a = r * w + k; g.q(a, a + w, a + w + 1, a + 1); }
  const cap = (ins, y, s) => { const c = pts.map((p, k) => new THREE.Vector2(p[0] - N[k][0] * ins, p[1] - N[k][1] * ins)), f = THREE.ShapeUtils.triangulateShape(c, []), b = g.p.length / 3; c.forEach((p) => g.v(p.x, y, p.y, 0, s, 0, o.grain === 2 ? p.y : p.x, o.grain === 2 ? p.x : p.y)); for (const t of f) s > 0 ? g.tri(b + t[0], b + t[2], b + t[1]) : g.tri(b + t[0], b + t[1], b + t[2]); };
  cap(bt, h, 1); cap(bb, 0, -1); return g;
}

// 曲面の板。fn(u,v)→[x,y,z]、厚み th（0なら1枚）
export function sheet(fn, nu, nv, th = 0, su = 1, sv = 1) {
  const g = new G(), at = (i, j) => fn(i / nu, j / nv), P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at(i, j)); const w = nu + 1; const NN = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = P[j * w + Math.max(i - 1, 0)], b = P[j * w + Math.min(i + 1, nu)], c = P[Math.max(j - 1, 0) * w + i], d = P[Math.min(j + 1, nv) * w + i]; const u = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = V(d[0] - c[0], d[1] - c[1], d[2] - c[2]), n = V().crossVectors(u, v); if (n.lengthSq() < 1e-16) n.set(0, 1, 0); n.normalize(); NN.push(n); }
  const put = (off, s) => { const b = g.p.length / 3; for (let k = 0; k < P.length; k++) { const n = NN[k], i = k % w, j = (k / w) | 0; g.v(P[k][0] + n.x * off, P[k][1] + n.y * off, P[k][2] + n.z * off, n.x * s, n.y * s, n.z * s, (i / nu) * su, (j / nv) * sv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * w + i; s > 0 ? g.q(a, a + 1, a + 1 + w, a + w) : g.q(a, a + w, a + 1 + w, a + 1); } };
  put(th / 2, 1); if (th > 0) { put(-th / 2, -1); const E = []; for (let i = 0; i <= nu; i++) E.push(i); for (let j = 1; j <= nv; j++) E.push(j * w + nu); for (let i = nu - 1; i >= 0; i--) E.push(nv * w + i); for (let j = nv - 1; j >= 0; j--) E.push(j * w);
    const b = g.p.length / 3; E.forEach((k, e) => { const a = P[E[Math.max(e - 1, 0)]], c = P[E[Math.min(e + 1, E.length - 1)]], t = V(c[0] - a[0], c[1] - a[1], c[2] - a[2]), o2 = V().crossVectors(t, NN[k]).normalize(), n = NN[k]; for (const s of [1, 0.55, -0.55, -1]) { const bul = (1 - s * s) * th * 0.45, nx = o2.clone().multiplyScalar(1 - s * s * 0.5).addScaledVector(n, s * 0.6).normalize(); g.v(P[k][0] + n.x * s * th / 2 + o2.x * bul, P[k][1] + n.y * s * th / 2 + o2.y * bul, P[k][2] + n.z * s * th / 2 + o2.z * bul, nx.x, nx.y, nx.z, e * 0.01, s * th); } }); for (let e = 0; e < E.length - 1; e++) for (let s = 0; s < 3; s++) { const a = b + e * 4 + s; g.q(a, a + 1, a + 5, a + 4); } }
  return g;
}

// 断面の輪を重ねて面を張る。rings: 同じ点数の [[x,y,z]..] の配列
export function loft(rings, o = {}) {
  const g = new G(), m = rings[0].length, w = m + 1; let len = 0; rings.forEach((r, k) => { if (k) len += Math.hypot(r[0][0] - rings[k - 1][0][0], r[0][1] - rings[k - 1][0][1], r[0][2] - rings[k - 1][0][2]); let c = 0; for (let j = 0; j <= m; j++) { const p = r[j % m], q = r[(j - 1 + m) % m]; if (j) c += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); g.v(p[0], p[1], p[2], 0, 1, 0, o.along ? len : c, o.along ? c : len); } });
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < m; j++) { const a = k * w + j; o.flip ? g.q(a, a + 1, a + w + 1, a + w) : g.q(a, a + w, a + w + 1, a + 1); }
  if (o.caps) for (const e of [0, rings.length - 1]) { const r = rings[e], c = [0, 0, 0]; r.forEach((p) => p.forEach((x, k) => (c[k] += x / m))); const b = g.v(c[0], c[1], c[2], 0, 1, 0, 0, 0); r.forEach((p) => g.v(p[0], p[1], p[2], 0, 1, 0, p[0], p[2])); for (let j = 0; j < m; j++) { const i0 = b + 1 + j, i1 = b + 1 + ((j + 1) % m); (e === 0) !== !!o.flip ? g.tri(b, i0, i1) : g.tri(b, i1, i0); } }
  return g.renormal();
}

// ふくらんだクッション。puff:上下のふくらみ side:横のふくらみ
export function cushion(w, h, d, o = {}) {
  const r = o.r ?? Math.min(h * 0.42, 0.07), pf = o.puff ?? 0.03, pb = o.bottom ?? pf * 0.35, sd = o.side ?? 0.012, nx = o.nx ?? Math.max(8, Math.round(w * 26)), nz = o.nz ?? Math.max(8, Math.round(d * 26)), R = rng(o.seed ?? 1), tuft = o.tuft || [], ph = R() * 6, wr = o.wrinkle ?? 0.0025;
  const f = (x, y, z) => { const a = clamp(x / (w / 2), -1, 1), b = clamp(y / (h / 2), -1, 1), c = clamp(z / (d / 2), -1, 1); const ea = 1 - Math.pow(Math.abs(a), 2.6), ec = 1 - Math.pow(Math.abs(c), 2.6), eb = 1 - b * b; let ny = y + (b > 0 ? pf * b : pb * b) * Math.max(0, ea) * Math.max(0, ec); let X = x + Math.sign(a) * sd * eb * Math.abs(a) ** 3 * (0.4 + 0.6 * ec), Z = z + Math.sign(c) * sd * eb * Math.abs(c) ** 3 * (0.4 + 0.6 * ea); if (o.pinch) { const k = o.pinch * (Math.abs(a) * Math.abs(c)) ** 3; ny *= 1 - k; }
    ny += wr * (Math.sin(x * 23 + z * 9 + ph) + Math.sin(z * 31 - x * 7 + ph * 2)) * 0.5 * Math.max(0, Math.abs(b)); for (const [tx, tz, dp, tr] of tuft) { const q = Math.hypot(x - tx, z - tz) / tr; if (b > 0) ny -= dp * Math.exp(-q * q * 2.2) * b; } return [X, ny, Z]; };
  const g = box(w, h, d, r, { seg: o.seg ?? 5, div: [nx, Math.max(1, Math.round(h * 10)), nz], grain: 0 }).map(f); g.f = f; g.dim = [w, h, d, r]; return g;
}
export function piping(c, r = 0.006, y = 0.5, n = 10) { const [w, h, d, rr] = c.dim, yy = (h / 2 - rr) * (y * 2) + rr * 0.72 * Math.sign(y), k = rr * 0.72, p = round2([[-w / 2 + rr - k, -d / 2 + rr - k, rr], [w / 2 - rr + k, -d / 2 + rr - k, rr], [w / 2 - rr + k, d / 2 - rr + k, rr], [-w / 2 + rr - k, d / 2 - rr + k, rr]], true, 5); const pts = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), s = Math.max(1, Math.round(L / 0.06)); for (let q = 0; q < s; q++) pts.push(c.f(lerp(a[0], b[0], q / s), yy, lerp(a[1], b[1], q / s))); }); return tube(pts, r, 6, { closed: true }); }
