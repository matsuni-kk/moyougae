// 部屋を4cmの粒に分け、光が壁・床・家具で跳ね返る様子を計算する。結果は13cm間隔の点に貯める。
// 画面に写る面は、さらに1画素ずつ周りの粒へ線を飛ばして光を集め直す（GATHER）。家具の下や隅の陰、色の照り返しはここで出る
import * as THREE from 'three';
import { PX, PY, PZ, TX, TY, GI_GLSL, U } from './mat.js';
export const VX = 128, VY = 72, VZ = 128;
const VS = `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.);} `;
const COMMON = `precision highp sampler3D; precision highp float;
#define texture2D texture
uniform sampler3D uVox; uniform int uFrame,uRays,uLn; uniform float uAlpha; uniform vec3 uSunD,uSunC,uZen,uHor,uFill,uWallC; uniform vec4 uLp[10]; uniform vec4 uLc[10]; uniform vec3 uRoomMin,uRoomMax; uniform float uOpen,uMaxL;
${GI_GLSL}
const vec3 VN=vec3(${VX}.,${VY}.,${VZ}.);
float hash(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z);} 
// 当たったら true。外へ出たら hn に出た面の向き
vec4 mPl=vec4(0.); // 線を出した面。自分の面の粒に当たったことにしないための平面
bool march(vec3 ro, vec3 rd, float tm, float sd, out vec3 hp, out vec3 hn, out vec3 al){
  vec3 k=VN/uGSize; vec3 g=(ro-uGMin)*k; vec3 d=rd*k; vec3 st=vec3(d.x<0.?-1.:1.,d.y<0.?-1.:1.,d.z<0.?-1.:1.); vec3 inv=1./max(abs(d),vec3(1e-6)); vec3 c=floor(g); vec3 tM=(st*(c-g)+st*.5+.5)*inv; float t=0.; hn=vec3(0.); al=vec3(0.);
  for(int i=0;i<270;i++){ vec3 m=step(tM.xyz,tM.yzx)*step(tM.xyz,tM.zxy); if(m.x+m.y+m.z>1.5) m=vec3(1.,0.,0.)*step(.5,m.x)+vec3(0.,1.,0.)*step(.5,m.y)*(1.-step(.5,m.x)); t=dot(m,tM); if(t>tm){ hp=ro+rd*tm; hn=vec3(0.); return false; } c+=m*st; tM+=m*inv; hn=-m*st;
    if(any(lessThan(c,vec3(0.)))||any(greaterThanEqual(c,VN))){ hp=ro+rd*t; return false; }
    vec4 v=texelFetch(uVox,ivec3(c),0); if(v.a>0.&&v.a>=hash(c+sd)&&(t>.35||dot(mPl.xyz,uGMin+(c+.5)/k)>=mPl.w)){ hp=ro+rd*t; al=v.rgb*v.rgb; return true; } }
  hp=ro+rd*t; hn=vec3(0.,1.,0.); return false; }
vec3 sky(vec3 d){ return d.y<0.?uHor*.42:mix(uHor,uZen,pow(clamp(d.y,0.,1.),.55)); }
bool windowSide(vec3 hn){ return hn.x>.5||hn.z>.5; } // -x側と-z側から出た＝窓の外
vec3 direct(vec3 p, vec3 n, float sd, float sk){ vec3 E=vec3(0.),a,b,c; float nl=dot(n,uSunD); if(nl>0.&&uSunC.r>0.){ if(!march(p,uSunD,99.,sd,a,b,c)&&(windowSide(b)||(uOpen>.5&&b.y<-.5))) E+=uSunC*nl*sk; }
  if(uLn>0){ float cw[10]; float W=0.; for(int j=0;j<uLn;j++){ vec3 v=uLp[j].xyz-p; float d2=dot(v,v); W+=max(dot(n,v),0.)*inversesqrt(d2+1e-6)*dot(uLc[j].rgb,vec3(.3,.5,.2))/(d2+.075); cw[j]=W; } if(W<=0.) return E; float rk=hash(p*91.7+sd)*W; int k=0; for(int j=0;j<uLn-1;j++) if(cw[j]<rk) k=j+1; float pk=(cw[k]-(k>0?cw[k-1]:0.))/W; if(pk<=0.) return E; vec4 L=uLp[k]; vec3 v=L.xyz-p; float d=length(v); v/=d; float c0=dot(n,v); if(c0>0.&&!march(p,v,max(d-L.w-.05,.01),sd+3.,a,b,c)) E+=uLc[k].rgb*c0/(d*d+.075)/pk; } return E; }
// 部屋の中のある点から見た、向き d の明るさ
vec3 look(vec3 p, vec3 d, float sd, out bool hit){ vec3 hp,hn,al; hit=march(p,d,99.,sd,hp,hn,al); mPl=vec4(0.); if(!hit&&windowSide(hn)) return sky(d); if(!hit) al=uWallC; if(!(hn.y<-.5||hit||hn.x<-.5||hn.z<-.5)) return vec3(0.); vec3 q2=hp+hn*.045; return al*(giE(hp,hn)+direct(q2,hn,sd,hit?1.:.3))*.3183+(hit?vec3(0.):hn.y<-.5?uFill*1.5+uOpen*sky(d)*.16:uFill*.55); }
`;
const FS = `${COMMON}layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
void main(){ ivec2 px=ivec2(gl_FragCoord.xy); ivec2 tl=px/ivec2(${PX},${PZ}); ivec3 pc=ivec3(px.x-tl.x*${PX},tl.y*${TX}+tl.x,px.y-tl.y*${PZ}); vec3 cell=uGSize/vec3(${PX}.,${PY}.,${PZ}.); vec3 p=uGMin+(vec3(pc)+.5)*cell;
  vec4 v=texelFetch(uVox,ivec3((p-uGMin)/uGSize*VN),0); float valid=v.a>.5?0.:1.; vec4 p0=texelFetch(uG0,px,0),p1=texelFetch(uG1,px,0),p2=texelFetch(uG2,px,0),p3=texelFetch(uG3,px,0);
  vec3 a0=vec3(0.),ax=vec3(0.),ay=vec3(0.),az=vec3(0.); vec3 vc=max(max(uRoomMin-p,p-uRoomMax),0.); 
  if(valid>.5&&max(vc.x,vc.z)<.4){ vec2 r0=vec2(hash(vec3(pc)+.5),hash(vec3(pc).zxy+7.7)); 
    for(int k=0;k<uRays;k++){ float q=float(uFrame*uRays+k); vec2 r=fract(r0+q*vec2(.7548776662,.5698402910)); float z=1.-2.*r.y,s=sqrt(max(0.,1.-z*z)),ph=6.2831853*r.x; vec3 d=vec3(cos(ph)*s,z,sin(ph)*s); float sd=fract(q*.6180339)*97.; bool hit; vec3 L=min(look(p,d,sd,hit),vec3(uMaxL)); a0+=L; ax+=L*d.x; ay+=L*d.y; az+=L*d.z; }
    float w=3.14159265/float(uRays); a0*=w; ax*=2.*w; ay*=2.*w; az*=2.*w;
    // 影を個別に作らない照明は、点の側で直接受ける
    for(int k=0;k<uLn;k++){ if(uLc[k].a>.5){ vec4 L=uLp[k]; vec3 l=L.xyz-p; float d=length(l); l/=d; vec3 a,b,c; float fr=float(uFrame); vec3 jt=vec3(hash(p*31.+fr*.137),hash(p.zxy*27.+fr*.171),hash(p.yzx*29.+fr*.113))*2.-1.; vec3 l2=L.xyz+jt*.16-p; float d2=length(l2); if(!march(p+jt.zxy*.05,l2/d2,max(d2-L.w-.12,.01),fr*.37,a,b,c)){ vec3 E=uLc[k].rgb/(d*d+.075); a0+=E*.25; ax+=E*.5*l.x; ay+=E*.5*l.y; az+=E*.5*l.z; } } }
  }
  o0=mix(p0,vec4(a0,1.)*valid,uAlpha); o1=mix(p1,vec4(ax*valid,1.),uAlpha); o2=mix(p2,vec4(ay*valid,1.),uAlpha); o3=mix(p3,vec4(az*valid,1.),uAlpha); }`;
// 1画素につき線を1本。真上ほど多く飛ばし、当たった所の明るさをそのまま受ける光の量にする。o1=向きと奥行き（ぼかしの時に同じ面かを見分ける）
const GATHER_FS = `${COMMON}in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform sampler2D tN,tD,tH; uniform mat4 uIP,uCW; uniform float uK,uW; uniform vec2 uR,nf;
float ig(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){ ivec2 fp=ivec2(vUv*vec2(textureSize(tD,0))); float d=texelFetch(tD,fp,0).r; if(d>=1.){ o0=vec4(0.); o1=vec4(0.,0.,1.,99.); return; } vec2 uv=(vec2(fp)+.5)/vec2(textureSize(tD,0)); vec4 q=uIP*vec4(uv*2.-1.,d*2.-1.,1.); vec3 vp=q.xyz/q.w,vn=normalize(texelFetch(tN,fp,0).xyz*2.-1.); o1=vec4(vn,-vp.z); vec3 p=(uCW*vec4(vp,1.)).xyz,n=normalize(mat3(uCW)*vn);
 if(p.y<-.01||any(greaterThan(p,uRoomMax+.03))||p.x<uRoomMin.x-.175||p.z<uRoomMin.z-.175){ o0=vec4(giE(p,n),1.); return; }
 vec2 px=gl_FragCoord.xy; vec2 xi=fract(vec2(ig(px),ig(px.yx+vec2(47.,13.)))+uK*vec2(.7548776662,.5698402910)); float r=sqrt(xi.x),ph=6.2831853*xi.y; vec3 u=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):cross(n,vec3(1.,0.,0.))),v=cross(n,u),rd=normalize(u*cos(ph)*r+v*sin(ph)*r+n*sqrt(max(1.-xi.x,0.)));
 vec3 ro=p+n*.03+rd*.012; mPl=vec4(n,dot(n,p)+.034); bool hit; vec3 L=look(ro,rd,fract(uK*.6180339)*97.+ig(px+5.)*13.,hit)*3.14159265; vec3 b=giE(p,n); float l=dot(L,vec3(.3333)),c=dot(b,vec3(.3333))*5.+.02; L*=min(1.,c/max(l,1e-5)); if(uLn>0){ int m=0; for(int j=0;j<uLn;j++) if(uLc[j].a>.5) m++; if(m>0){ int w=int(fract(uK*.6180339+ig(px+11.))*float(m)),z=-1; for(int j=0;j<uLn;j++) if(uLc[j].a>.5){ if(w==0){ z=j; } w--; } if(z>=0){ vec3 jt=vec3(hash(vec3(px,uK)),hash(vec3(uK,px)),hash(vec3(px.y,uK,px.x)))*2.-1.,l=uLp[z].xyz+jt*.1-p,a,e,f; float D=length(l),cn=dot(n,l)/D; mPl=vec4(n,dot(n,p)+.034); if(cn>0.&&!march(ro,l/D,max(D-uLp[z].w-.1,.01),uK*.37,a,e,f)) L+=uLc[z].rgb*cn/(D*D+.075)*float(m); mPl=vec4(0.); } } } if(any(isnan(L))) L=b; o0=vec4(mix(texelFetch(tH,ivec2(px),0).rgb,L,uW),1.); }`;
// 同じ面どうしだけでならす。uSt を1,2,4と広げて重ねると、少ない線でもなめらかになる
const SMOOTH_FS = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA,tG; uniform vec4 uP; uniform float uSt; vec3 ps(vec2 uv,float z){ return vec3((uv*2.-1.+uP.zw)/uP.xy*z,-z); }
void main(){ ivec2 c=ivec2(gl_FragCoord.xy),S=textureSize(tA,0)-1; vec4 g=texelFetch(tG,c,0); if(g.w>90.){ o=vec4(0.); return; } vec2 R=vec2(S+1); vec3 p=ps((vec2(c)+.5)/R,g.w),s=vec3(0.); float W=0.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ ivec2 q=clamp(c+ivec2(x,y)*int(uSt),ivec2(0),S); vec4 h=texelFetch(tG,q,0); if(h.w>90.) continue; vec3 e=ps((vec2(q)+.5)/R,h.w)-p; float w=exp(-float(x*x+y*y)*.22)*exp(-abs(dot(e,g.xyz))*160.)*exp(-dot(e,e)*10.)*pow(max(dot(h.xyz,g.xyz),0.),12.); s+=texelFetch(tA,q,0).rgb*w; W+=w; } o=vec4(W>1e-5?s/W:texelFetch(tA,c,0).rgb,1.); }`;
export class GI {
  constructor(r) {
    this.r = r; const mk = () => new THREE.WebGLRenderTarget(PX * TX, PZ * TY, { count: 4, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }); this.a = mk(); this.b = mk();
    this.data = new Uint8Array(VX * VY * VZ * 4); this.tex = new THREE.Data3DTexture(this.data, VX, VY, VZ); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true;
    this.occ = new Float32Array(VX * VY * VZ); this.acc = new Float32Array(VX * VY * VZ * 3); const v3 = () => ({ value: new THREE.Vector3() });
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false, uniforms: { uVox: { value: this.tex }, uFrame: { value: 0 }, uRays: { value: 4 }, uLn: { value: 0 }, uAlpha: { value: 1 }, uSunD: v3(), uSunC: v3(), uZen: v3(), uHor: v3(), uFill: v3(), uWallC: v3(), uRoomMin: v3(), uRoomMax: v3(), uOpen: { value: 1 }, uMaxL: { value: 40 }, uLp: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uLc: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uG0: { value: null }, uG1: { value: null }, uG2: { value: null }, uG3: { value: null }, uGMin: U.uGMin, uGSize: U.uGSize } });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.q.frustumCulled = false; this.cam = new THREE.Camera(); this.n = 0; this.frame = 0;
  }
  bounds(min, size) { U.uGMin.value.copy(min); U.uGSize.value.copy(size); }
  begin() { if (this.base) { this.occ.set(this.base.o); this.acc.set(this.base.a); } else { this.occ.fill(0); this.acc.fill(0); } }
  // 点の集まりを粒に入れる。pts:[x,y,z,面積]×n
  splat(pts, mat, rgb) {
    const e = mat.elements, m = U.uGMin.value, s = U.uGSize.value, kx = VX / s.x, ky = VY / s.y, kz = VZ / s.z, ia = kx * ky * 0.85, O = this.occ, A = this.acc;
    for (let k = 0; k < pts.length; k += 4) { const x = pts[k], y = pts[k + 1], z = pts[k + 2]; const ix = ((e[0] * x + e[4] * y + e[8] * z + e[12] - m.x) * kx) | 0, iy = ((e[1] * x + e[5] * y + e[9] * z + e[13] - m.y) * ky) | 0, iz = ((e[2] * x + e[6] * y + e[10] * z + e[14] - m.z) * kz) | 0; if (ix < 0 || iy < 0 || iz < 0 || ix >= VX || iy >= VY || iz >= VZ) continue; const i = ix + VX * (iy + VY * iz), w = pts[k + 3] * ia; O[i] += w; A[i * 3] += rgb[0] * w; A[i * 3 + 1] += rgb[1] * w; A[i * 3 + 2] += rgb[2] * w; }
  }
  // 壁と床は部屋を替えた時だけ粒にし、家具を動かす間は使い回す
  walls(fn) { this.base = null; this.occ.fill(0); this.acc.fill(0); const m = U.uGMin.value, s = U.uGSize.value; for (let z = 0; z < VZ; z++) for (let y = 0; y < VY; y++) for (let x = 0; x < VX; x++) { const c = fn(m.x + ((x + 0.5) / VX) * s.x, m.y + ((y + 0.5) / VY) * s.y, m.z + ((z + 0.5) / VZ) * s.z); if (c) { const i = x + VX * (y + VY * z); this.occ[i] = 9; this.acc[i * 3] = c[0] * 9; this.acc[i * 3 + 1] = c[1] * 9; this.acc[i * 3 + 2] = c[2] * 9; } } this.base = { o: this.occ.slice(), a: this.acc.slice() }; }
  end() { const D = this.data, O = this.occ, A = this.acc; for (let i = 0; i < O.length; i++) { const o = O[i]; if (o > 0) { D[i * 4] = Math.sqrt(A[i * 3] / o) * 255; D[i * 4 + 1] = Math.sqrt(A[i * 3 + 1] / o) * 255; D[i * 4 + 2] = Math.sqrt(A[i * 3 + 2] / o) * 255; D[i * 4 + 3] = Math.min(255, o * 255); } else D[i * 4 + 3] = 0; } this.tex.needsUpdate = true; }
  // 画面に写る面が受ける光を集め直す。d.rN=向きと奥行き。結果は rO（粗い絵）と rG（向きと奥行き）
  gather(d, cam, k, w, pass) {
    const F = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, gw = Math.max(2, Math.floor(d.w / (d.q || 2))), gh = Math.max(2, Math.floor(d.h / (d.q || 2))), T = (o) => new THREE.WebGLRenderTarget(gw, gh, { ...F, ...o }); if (!d.g0) { d.g0 = T({ count: 2 }); d.g1 = T({ count: 2 }); d.s0 = T(); d.s1 = T(); d.gk = 0; }
    this.mG ||= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: GATHER_FS, depthTest: false, depthWrite: false, uniforms: { ...this.m.uniforms, ...Object.fromEntries(['uG0', 'uG1', 'uG2', 'uG3'].map((q) => [q, U[q]])), tN: { value: null }, tD: { value: null }, tH: { value: null }, uIP: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uK: { value: 0 }, uW: { value: 1 }, uR: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() } } }); this.mS ||= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: SMOOTH_FS, depthTest: false, depthWrite: false, uniforms: { tA: { value: null }, tG: { value: null }, uP: { value: new THREE.Vector4() }, uSt: { value: 1 } } });
    const u = this.mG.uniforms; u.tN.value = d.rN.texture; u.tD.value = d.rN.depthTexture; u.tH.value = d.g1.textures[0]; u.uIP.value.copy(cam.projectionMatrixInverse); u.uCW.value.copy(cam.matrixWorld); u.uK.value = k % 1024; u.uW.value = w; pass(this.mG, d.g0); const e = cam.projectionMatrix.elements, s = this.mS.uniforms; s.tG.value = d.g0.textures[1]; s.uP.value.set(e[0], e[5], e[8], e[9]);
    let a = d.g0.textures[0]; for (const st of w > (this.m.uniforms.uSunC.value.x > 1 ? 0.24 : 0.05) ? [1, 2, 4] : [1, 2]) { const o = a === d.s0.texture ? d.s1 : d.s0; s.tA.value = a; s.uSt.value = st; pass(this.mS, o); a = o.texture; } d.gO = a; d.gG = d.g0.textures[1]; const t = d.g0; d.g0 = d.g1; d.g1 = t;
  }
  soften(k = 6) { this.n = Math.min(this.n, k); this.re = true; }
  update(rays) {
    if (this.re && this.n === 40) { this.n = 10; this.re = false; } // 前の光の残りを薄める
    const u = this.m.uniforms, A = this.a, B = this.b; u.uG0.value = A.textures[0]; u.uG1.value = A.textures[1]; u.uG2.value = A.textures[2]; u.uG3.value = A.textures[3]; u.uFrame.value = this.frame++ % 4096; u.uRays.value = rays; u.uAlpha.value = Math.max(1 / (this.n + 1), 0.012);
    const o = this.r.getRenderTarget(); this.r.setRenderTarget(B); this.r.render(this.q, this.cam); this.r.setRenderTarget(o); this.a = B; this.b = A; this.n++; U.uG0.value = B.textures[0]; U.uG1.value = B.textures[1]; U.uG2.value = B.textures[2]; U.uG3.value = B.textures[3];
  }
}
