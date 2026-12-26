// 窓の外の木。枝と葉を本当の形で作るので、窓ごしに見え、差し込む光に枝葉の影も落ちる
import * as THREE from 'three';
import { G, lerp, clamp, TAU } from './geo.js';

export const TREES = {
  trees: { leaf: ['#48662f', '#6d8a45', '#92a562', '#36522c'], n: 1, s: 0.05, bark: '#4a3b2e' },
  eda: { leaf: null, bark: '#4b4540' },
  sakura: { leaf: ['#f3b7c6', '#fbdce3', '#e996ad', '#fdeef0'], n: 1.5, s: 0.03, bark: '#3f302c' },
  momiji: { leaf: ['#c8431d', '#e27a22', '#f0a52e', '#9e2a1c'], n: 1.1, s: 0.042, bark: '#3d2f28' },
};
const FS = `varying vec3 vL,vCam,vC; uniform vec4 uW; uniform vec3 uA,uSl; uniform float uSh;
void main(){ float tt=vCam.z/(vCam.z-vL.z); vec2 q=mix(vCam.xy,vL.xy,tt); if(any(lessThan(q,uW.xy))||any(greaterThan(q,uW.zw))) discard; float lit=fract(vC.g*3.7+vC.r*5.3+vC.b); vec3 c=vC*(uA*(.55+.45*lit)+uSl*(uSh>.5?.08+.42*lit*lit:.08)); gl_FragColor=vec4(c,1.); }`;
const VS = 'attribute vec3 tint; varying vec3 vL,vCam,vC; void main(){ vL=position; vC=tint; vCam=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);} ';

// q:窓 z0,z1:奥行きの範囲 top:上の限界。根元は窓より下に置き、枝が窓を横切るように育てる
export function growTree(q, kind, R, T, top) {
  const K = TREES[kind], P = [], N = [], C = [], I = [], z0 = -T - 0.5, z1 = -T - 0.09, tips = [], bark = new THREE.Color(K.bark), tmp = new THREE.Color(); const push = (p, n, c) => { P.push(...p); N.push(...n); C.push(c.r, c.g, c.b); return P.length / 3 - 1; };
  const seg = (a, b, ra, rb) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, u = Math.abs(d[1] / l) > 0.8 ? [1, 0, 0] : [0, 1, 0]; let e = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; const el = Math.hypot(...e); e = e.map((v) => v / el); const f = [(d[1] * e[2] - d[2] * e[1]) / l, (d[2] * e[0] - d[0] * e[2]) / l, (d[0] * e[1] - d[1] * e[0]) / l], m = ra > 0.012 ? 7 : 4, s = P.length / 3; tmp.copy(bark).multiplyScalar(0.8 + 0.4 * R()); for (let k = 0; k < m; k++) { const t = (k / m) * TAU, n = [0, 1, 2].map((i) => e[i] * Math.cos(t) + f[i] * Math.sin(t)); push(a.map((v, i) => v + n[i] * ra), n, tmp); push(b.map((v, i) => v + n[i] * rb), n, tmp); } for (let k = 0; k < m; k++) { const i = s + k * 2, j = s + ((k + 1) % m) * 2; I.push(i, j, i + 1, j, j + 1, i + 1); } };
  const grow = (p, a, r, len, dep) => { let x = p, an = a; const n = dep > 3 ? 5 : 4; for (let k = 0; k < n; k++) { an += R.r(-0.2, 0.2) - Math.sin(an) * 0.035 * dep; const l = len / n, b = [x[0] + Math.sin(an) * l, x[1] + Math.cos(an) * l, clamp(x[2] + R.r(-0.035, 0.035), z0, z1)], rb = lerp(r, r * 0.66, (k + 1) / n); if (b[1] > top) return; seg(x, b, lerp(r, r * 0.66, k / n), rb); x = b; if (dep < 3) tips.push(b); if (k > 0 && k < n - 1 && dep > 0 && R() < 0.75) grow(x, an + (R() < 0.5 ? -1 : 1) * R.r(0.5, 1.05), rb * R.r(0.42, 0.62), len * R.r(0.42, 0.68), dep - 1); } if (dep > 0 && r > 0.0022) { grow(x, an - R.r(0.2, 0.55), r * 0.62, len * R.r(0.6, 0.82), dep - 1); grow(x, an + R.r(0.2, 0.55), r * 0.56, len * R.r(0.55, 0.8), dep - 1); } else tips.push(x); };
  // 斜め上から見下ろす視線が通る位置に幹を立てる
  const n = q.w > 2.1 ? 2 : 1; for (let k = 0; k < n; k++) { const x = q.s + (n > 1 ? (k - 0.5) * q.w * 0.75 : -q.w * 0.12) + R.r(-0.2, 0.2) * q.w; grow([x, q.y - 1.5, lerp(z0, z1, R.r(0.2, 0.8))], R.r(-0.16, 0.16), R.r(0.034, 0.05), q.h * 0.95 + 0.35, 5); }
  if (K.leaf) { const want = Math.round(1500 * K.n * clamp(q.w * q.h / 2.2, 0.5, 1.5)); for (let k = 0; k < want && tips.length; k++) { const b = R.pick(tips), rr = 0.09, o = [b[0] + R.r(-rr, rr), b[1] + R.r(-rr, rr), clamp(b[2] + R.r(-0.05, 0.05), z0, z1)]; if (o[1] > top) continue; const s = K.s * R.r(0.6, 1.25), a = R() * TAU, t = R.r(-0.8, 0.8), u = [Math.cos(a) * s, Math.sin(a) * s, t * s * 0.5], v = [-Math.sin(a) * s * 0.55, Math.cos(a) * s * 0.55, R.r(-0.5, 0.5) * s]; tmp.set(R.pick(K.leaf)).multiplyScalar(R.r(0.8, 1.15)); const m = kind === 'sakura' ? [[-1, -0.6], [0, -1.7], [1, -0.4], [0.8, 1.2], [-0.8, 1.3]] : [[-1, 0], [-0.25, -0.9], [0.5, -0.7], [1.1, 0], [0.5, 0.7], [-0.25, 0.9]], i = m.map(([c, d]) => push([0, 1, 2].map((j) => o[j] + u[j] * c + v[j] * d), [0, 0, 1], tmp)); for (let j = 1; j < i.length - 1; j++) I.push(i[0], i[j], i[j + 1]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
export const treeMat = (rect, u, leafy) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uW: { value: rect }, uA: u.uTA, uSl: u.uTS, uSh: { value: leafy ? 1 : 0 } }, side: THREE.DoubleSide });
void G;
