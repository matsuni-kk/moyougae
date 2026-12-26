// 窓の外の木。枝と葉を本当の形で作るので、窓ごしに見え、差し込む光に枝葉の影も落ちる
import * as THREE from 'three';
import { rng, lerp, clamp, smooth, TAU } from './geo.js';

// leaf:葉の色 n:枚数 s:大きさ tr:日が透けた時の色の変わり方
export const TREES = {
  trees: { leaf: ['#48662f', '#6d8a45', '#92a562', '#36522c'], n: 1.3, s: 0.044, bark: '#6b5a49', id: 1, tr: [1.85, 1.6, 0.75] },
  eda: { leaf: null, bark: '#6e655c', id: 0, tr: [1, 1, 1] },
  sakura: { leaf: ['#f6c3cf', '#fbe0e6', '#f0abbd', '#fdf1f2'], n: 2, s: 0.027, bark: '#54423c', id: 2, tr: [1.05, 0.95, 0.96] },
  momiji: { leaf: ['#c8431d', '#e27a22', '#f0a52e', '#9e2a1c'], n: 1.5, s: 0.041, bark: '#5b4a3f', id: 3, tr: [1.5, 1.75, 1.1] },
};
const VS = `attribute vec4 aN,aT,aU; varying vec3 vL,vCam,vN,vS; varying vec4 vT,vU; varying float vK; uniform vec3 uL;
void main(){ vN=aN.xyz; vK=aN.w; vT=aT; vU=aU; vS=uL*mat3(modelMatrix); vec3 p=position; if(vK<.5) p+=vN*aU.z; vL=p; vCam=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);} `;
// 葉：表に当たる光・裏から透ける光・折れ目・葉脈・ほかの葉の影。枝：丸み・樹皮・積もった雪。奥にある物ほどふちをやわらかくする
const FS = `varying vec3 vL,vCam,vN,vS; varying vec4 vT,vU; varying float vK; uniform vec4 uW; uniform vec3 uA,uSl; uniform float uWx;
float h1(float x){ return fract(sin(x*127.1)*43758.5453);} float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=i.x+i.y*57.; return mix(mix(h1(a),h1(a+1.),f.x),mix(h1(a+57.),h1(a+58.),f.x),f.y); }
void main(){ float tt=vCam.z/(vCam.z-vL.z); vec2 q=mix(vCam.xy,vL.xy,tt); if(any(lessThan(q,uW.xy))||any(greaterThan(q,uW.zw))) discard; vec3 V=normalize(vCam-vL),N=normalize(vN),S=vS,alb=vT.rgb*vT.rgb,c; float ao=vT.a,a=1.; vec3 A=mix(uA,vec3(dot(uA,vec3(.333))),.55);
 float day=smoothstep(.22,.62,ao+.3*sin(vL.x*9.+S.x*14.)*sin(vL.y*11.+S.y*9.+vL.z*7.));
#if LEAF>0
 if(vK>.5){ vec2 p=vU.xy; float d,rib=0.,sd=sign(p.y+1e-5); vec3 al=alb;
#if LEAF==1
  float w=.72*pow(max(1.+p.x,0.),.8)*(1.-p.x); d=w-abs(p.y); float vx=(p.x-abs(p.y)*.75)*5.,fw=fwidth(vx); rib=(1.-smoothstep(.03,.1,abs(p.y)))*.8+(1.-smoothstep(.08,.24,abs(fract(vx)-.5)))*.45*(1.-smoothstep(.12,.4,fw)); al*=.86+.22*smoothstep(.0,.6,abs(p.y)/max(w,.1))+.12*p.x;
#elif LEAF==2
  float r=length(p),an=atan(p.y,p.x)*.7957747+vU.w,t=abs(fract(an)-.5)*2.; t=1.-t; d=(mix(.96,.42,t*t*t)-.13*smoothstep(.2,0.,t)-r)*.8; al=mix(al*vec3(.93,.55,.62),al,smoothstep(.0,.55,r)); al=mix(al,vec3(.8,.62,.3),smoothstep(.13,.05,abs(r-.2))*step(.55,h1(floor(an*4.)+vU.w*9.))*.7); rib=smoothstep(.2,0.,t)*.12; N=normalize(N+vec3(p*.35,0.)); sd=0.;
#else
  float r=length(p),an=abs(atan(p.y,p.x)),t=abs(fract(an/.86+.5)-.5)*2.,ln=mix(1.02,.5,an/3.1416); d=(ln*mix(1.,.36,pow(t,.62))-r)*.62; rib=(1.-smoothstep(.0,.16,t*r))*.55*step(r,ln); al*=.82+.3*smoothstep(.1,.8,r);
#endif
  float k=max(vU.z,fwidth(d)*.75); a=smoothstep(-k,k,d-k*.35); if(a<.01) discard; if(dot(N,V)<0.) N=-N; float nl=dot(N,S),up=N.y*.5+.5; float sh=smoothstep(-.12,.12,sin(dot(p,vec2(cos(vU.w*40.),sin(vU.w*40.)))*2.3+vU.w*60.)+.35); float s=day*mix(.25,1.,sh);
  vec3 tc=al*TR; c=al*A*(.42+.75*up)*mix(.45,1.,ao)+tc*A*.32*ao; c+=uSl*s*(al*max(nl,0.)*.9+tc*(max(-nl,0.)*.95+.16)); c*=1.+rib*(nl<0.?-.22:.3);
  vec3 hh=normalize(V+S); c+=(A*.05*pow(1.-max(dot(N,V),0.),3.)+uSl*s*.10*pow(max(dot(N,hh),0.),22.))*(LEAF==1?1.:.3); }
 else
#endif
 { float nv=dot(N,V); if(nv<0.) discard; a=vU.w*smoothstep(0.,max(vU.z/max(vU.y,1e-4)*.9,.12),nv); vec2 g=vec2(atan(N.z,N.x)*3.,vU.x*16.); float b=n1(g*vec2(3.5,1.))*.6+n1(g*vec2(7.,3.7)+9.)*.4; b=mix(.5,b,smoothstep(.004,.014,vU.y)); vec3 al=alb*(.45+1.1*b); al=mix(al,alb*vec3(.85,1.12,.72),smoothstep(.6,.8,n1(g*.6+30.))*.4*step(.012,vU.y)); if(uWx>1.5) al=mix(al,vec3(.82,.86,.92),smoothstep(.35,.7,N.y+.35*(b-.5)));
  float nl=max(dot(N,S),0.); c=al*A*(.55+.6*(N.y*.5+.5))*mix(.6,1.,nv)*mix(.55,1.,ao)+al*uSl*day*(nl*1.1+.1*pow(1.-nv,2.)); }
 gl_FragColor=vec4(c,a); }`;

// q:窓 z0,z1:奥行きの範囲 top:上の限界。根元は窓より下に置き、枝が窓を横切るように育てる
export function growTree(q, kind, R, T, top) {
  const K = TREES[kind], P = [], N = [], C = [], Q = [], U = [], z0 = -T - 0.5, z1 = -T - 0.09, tw = [], bark = new THREE.Color(K.bark), tmp = new THREE.Color(); // U:奥から手前へ並べて重ねる単位 [奥行き, 三角…]
  const enc = (v) => Math.round(Math.sqrt(clamp(v)) * 255), push = (p, n, w, c, ao, u) => { P.push(p[0], p[1], p[2]); N.push(n[0] * 127, n[1] * 127, n[2] * 127, w * 127); C.push(enc(c.r), enc(c.g), enc(c.b), ao * 255); Q.push(...u); return P.length / 3 - 1; }, far = (z) => clamp((z1 - z) / (z1 - z0));
  // 枝1本。節をなめらかにつなぎ、太い所ほど細かく分ける
  const tube = (L) => { const n = L.length; if (n < 2) return; const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), S = []; for (let k = 0; k < n - 1; k++) { const a = L[Math.max(0, k - 1)], b = L[k], c = L[k + 1], d = L[Math.min(n - 1, k + 2)], m = b[3] > 0.012 ? 3 : 1; for (let j = 0; j < m; j++) S.push([0, 1, 2, 3, 4].map((i) => (i < 3 ? cr(a[i], b[i], c[i], d[i], j / m) : lerp(b[i], c[i], j / m)))); } S.push(L[n - 1]);
    const m = L[0][3] > 0.012 ? 8 : 4; let s0 = -1, len = R.fork(P.length)() * 9; for (let k = 0; k < S.length; k++) { const a = S[Math.max(0, k - 1)], b = S[Math.min(S.length - 1, k + 1)], x = S[k], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, e = [dy / l, -dx / l], r = x[3], so = lerp(0.0008, 0.0075, far(x[2]) ** 1.3), al = Math.min(1, (r * 1.15) / (r + so * 0.55)); if (k) len += Math.hypot(x[0] - S[k - 1][0], x[1] - S[k - 1][1]); tmp.copy(bark).multiplyScalar(x[4]); const s = P.length / 3; for (let j = 0; j < m; j++) { const t = (j / m) * TAU, c = Math.cos(t), v = Math.sin(t), nn = [e[0] * c, e[1] * c, v]; push([x[0] + nn[0] * r, x[1] + nn[1] * r, x[2] + nn[2] * r], nn, 0, tmp, 0.8, [len, r, so, al]); } if (s0 >= 0) { const o = [x[2]]; for (let j = 0; j < m; j++) { const g = (j + 1) % m; o.push(s0 + j, s0 + g, s + j, s0 + g, s + g, s + j); } U.push(o); } s0 = s; } };
  const grow = (p, a, r, len, dep) => { let x = p, an = a; const n = dep > 3 ? 5 : 4, L = [[...p, r, 1]]; for (let k = 0; k < n; k++) { an += R.r(-0.2, 0.2) - Math.sin(an) * 0.035 * dep; const l = len / n, b = [x[0] + Math.sin(an) * l, x[1] + Math.cos(an) * l, clamp(x[2] + R.r(-0.035, 0.035), z0, z1)], rb = lerp(r, r * 0.66, (k + 1) / n); if (b[1] > top) return tube(L); L.push([...b, rb, 0.8 + 0.4 * R()]); if (dep < 3) tw.push([x, b, an, dep]); x = b; if (k > 0 && k < n - 1 && dep > 0 && R() < 0.75) grow(x, an + (R() < 0.5 ? -1 : 1) * R.r(0.5, 1.05), rb * R.r(0.42, 0.62), len * R.r(0.42, 0.68), dep - 1); } tube(L); if (dep > 0 && r > 0.0022) { grow(x, an - R.r(0.2, 0.55), r * 0.62, len * R.r(0.6, 0.82), dep - 1); grow(x, an + R.r(0.2, 0.55), r * 0.56, len * R.r(0.55, 0.8), dep - 1); } };
  // 斜め上から見下ろす視線が通る位置に幹を立てる
  const n = q.w > 2.1 ? 2 : 1; for (let k = 0; k < n; k++) { const x = q.s + (n > 1 ? (k - 0.5) * q.w * 0.75 : -q.w * 0.12) + R.r(-0.2, 0.2) * q.w; grow([x, q.y - 1.5, lerp(z0, z1, R.r(0.2, 0.8))], R.r(-0.16, 0.16), R.r(0.034, 0.05), q.h * 0.95 + 0.35, 5); }
  if (K.leaf && tw.length) leaves(K, R, tw, clamp(q.w * q.h / 2.2, 0.5, 1.5), top, z0, z1, far, push, U, tmp);
  U.sort((a, b) => a[0] - b[0]); const I = []; for (const o of U) for (let k = 1; k < o.length; k++) I.push(o[k]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.Int8BufferAttribute(N, 4, true)); g.setAttribute('aT', new THREE.Uint8BufferAttribute(C, 4, true)); g.setAttribute('aU', new THREE.Float32BufferAttribute(Q, 4)); g.setIndex(I); return g;
}
// 葉と花。小枝から生やし、重なりの奥ほど暗くする。面は葉の外形より少し大きく取り、細かい形は色を塗る時に切り抜く
const HULL = { 1: [[-1, 0], [-0.55, 0.85], [0.45, 0.7], [1.1, 0]], 2: [0, 1, 2, 3, 4].map((k) => [Math.cos((k / 5) * TAU) * 1.12, Math.sin((k / 5) * TAU) * 1.12]), 3: [[-0.7, -0.35], [0.1, -0.95], [0.8, -0.6], [1.05, 0], [0.8, 0.6], [0.1, 0.95], [-0.7, 0.35]] };
function leaves(K, R, tw, area, top, z0, z1, far, push, U, tmp) {
  const want = Math.round(1500 * K.n * area), L = [], D = new Map(), key = (x, y) => Math.round(x / 0.11) + ',' + Math.round(y / 0.11), id = K.id, H = HULL[id]; let bunch = null;
  for (let k = 0; k < want; k++) { const w = R.pick(tw), t = w[3] ? R() : 0.35 + 0.65 * R(), s = K.s * R.r(0.6, 1.25), side = R.sign(); let an, o; const b = [0, 1, 2].map((i) => lerp(w[0][i], w[1][i], t)); if (id === 2) { if (!bunch || R() < 0.24) bunch = b; o = bunch.map((v) => v + R.r(-0.035, 0.035)); an = R() * TAU; } else { an = w[2] + side * R.r(0.35, 1.25); an += Math.sin(Math.PI - an) * R.r(0.05, 0.5); const d = s * R.r(0.95, 1.7); o = [b[0] + Math.sin(an) * d, b[1] + Math.cos(an) * d, b[2] + R.r(-0.05, 0.05)]; } o[2] = clamp(o[2], z0, z1); if (o[1] > top) continue; L.push([o, an, s]); const c = key(o[0], o[1]); D.set(c, (D.get(c) || 0) + 1); }
  for (const [o, an, s] of L) { let den = 0; for (const [i, j, v] of [[0, 0, 1], [-0.11, 0, 0.5], [0.11, 0, 0.5], [0, 0.11, 0.9], [0, 0.22, 0.6]]) den += v * (D.get(key(o[0] + i, o[1] + j)) || 0); const f = far(o[2]), ao = clamp(1.05 - (den / 26) * (1 - f * 0.75) - R() * 0.22, 0.16, 1), se = R(), so = Math.min(0.42, lerp(0.0016, 0.0085, f ** 1.3) / s);
    const u = [Math.sin(an), Math.cos(an), R.r(-0.55, 0.45)], tl = R.r(-0.75, 0.75), sx = s, sy = id === 1 ? s * 0.55 : s, v = [-Math.cos(an) * Math.cos(tl), Math.sin(an) * Math.cos(tl), Math.sin(tl)]; const ul = Math.hypot(...u); for (let i = 0; i < 3; i++) u[i] /= ul; const nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; tmp.set(R.pick(K.leaf)).multiplyScalar(R.r(0.8, 1.15)); const e = [o[2]], at = (c, d, up) => [0, 1, 2].map((i) => o[i] + u[i] * c * sx + v[i] * d * sy + nn[i] * up * sy);
    if (id === 1) for (const g of [-1, 1]) { const fo = 0.42, m = [0, 1, 2].map((i) => nn[i] - v[i] * g * fo), l = Math.hypot(...m), q = H.map(([c, d]) => push(at(c, d * g, d * fo - (c > 1 ? 0.25 : 0)), m.map((x) => x / l), 1, tmp, ao, [c, d * g, so, se])); e.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    else { const q = H.map(([c, d]) => push(at(c, d, 0), nn, 1, tmp, ao, [c, d, so, se])); for (let j = 1; j < q.length - 1; j++) e.push(q[0], q[j], q[j + 1]); } U.push(e); }
}
export const treeMat = (rect, u, kind) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, defines: { LEAF: TREES[kind].id, TR: `vec3(${TREES[kind].tr.map((v) => v.toFixed(2))})` }, uniforms: { uW: { value: rect }, uA: u.uTA, uSl: u.uTS, uWx: u.uWx, uL: u.uL }, side: THREE.DoubleSide, transparent: true, depthWrite: false });
