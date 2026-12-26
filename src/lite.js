// 軽い描き方。1種類の小さな式だけで部屋全体を描く。
// 開いた直後（本番の質感の準備ができるまで）と、絵を描く専用の部品（GPU）が無い機械で使う
import * as THREE from 'three';
import { U, GI_GLSL } from './mat.js';
import { tex } from './tex.js';

// 絵を描く専用の部品が無く、ふつうの計算で肩代わりしている環境か
export function isSoft(gl) { try { const e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(n); } catch { return false; } }
const VS = 'precision highp float; in vec3 position,normal; in vec2 uv; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; out vec3 vWP,vN; out vec2 vU; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; vN=mat3(modelMatrix)*normal; vU=uv; gl_Position=projectionMatrix*viewMatrix*w; }';
const FS = `precision highp float; precision highp sampler2D; uniform vec3 cameraPosition;
#define texture2D texture
#include <packing>
in vec3 vWP,vN; in vec2 vU; out vec4 o; uniform vec3 uCol,uEm; uniform vec4 uK; uniform vec3 uHas; uniform sampler2D tT,tP,tS,uAO; uniform vec4 uTT,uPT; uniform mat4 uSM; uniform vec3 uSC,uSD,uFlatTop,uFlatBot,uBoxMax; uniform vec2 uRes,uSB; uniform float uGIOn;
${GI_GLSL}
float sh(vec3 p){ if(uSB.x<0.) return 1.; vec3 c=(uSM*vec4(p,1.)).xyz; if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.; vec2 s=vec2(textureSize(tS,0)),q=c.xy*s-.5,f=fract(q); ivec2 i=ivec2(floor(q)); float z=c.z-uSB.y; vec4 d; for(int k=0;k<4;k++) d[k]=step(z,unpackRGBAToDepth(texelFetch(tS,i+ivec2(k&1,k>>1),0))); return mix(mix(d.x,d.y,f.x),mix(d.z,d.w,f.x),f.y); }
void main(){ vec3 n=normalize(vN),v=normalize(cameraPosition-vWP); if(dot(n,v)<0.&&!gl_FrontFacing) n=-n; vec3 a=uCol; if(uHas.y>.5) a=texture(tP,vU*uPT.xy+uPT.zw).rgb; if(uHas.x>.5) a*=texture(tT,vU*uTT.xy).rgb*2.;
 bool gi=uGIOn>.5; vec3 p=vWP+n*.03,E=gi?giE(p,n):mix(uFlatBot,uFlatTop,n.y*.5+.5); float ao=gi&&uHas.z<.5?texture(uAO,gl_FragCoord.xy/uRes).r:1.,nl=max(dot(n,uSD),0.),s=nl>0.?sh(vWP+n*uSB.x):0.; vec3 S=uSC*nl*s;
 vec3 F0=mix(vec3(.04),a,uK.y),c=a*(1.-uK.y)*(E*ao+S)*.3183; 
 float ro=uK.x,g=1.-ro; if(ro<.7){ float nv=max(dot(n,v),0.); vec3 F=F0+(max(vec3(g),F0)-F0)*pow(1.-nv,5.); vec3 r=reflect(-v,n),R=gi?giE(vWP+r*.35,-r):mix(uFlatBot,uFlatTop,r.y*.5+.5); vec3 h=normalize(v+uSD); float e=2./max(ro*ro*ro*ro,.002); c+=F*(R*.3183*mix(1.,ao,.85)*mix(.7,1.,g)+S*pow(max(dot(n,h),0.),e)*(e+2.)*.04); }
 c+=uEm*(uHas.y>.5?a:vec3(1.)); if(uHas.z>.5){ float k=uK.z+(1.-uK.z)*(.06+.94*pow(1.-abs(dot(n,v)),5.)); o=vec4(c*uK.z+(k-uK.z)*vec3(.5),k); } else o=vec4(c,1.); }`;
// GPUの無い機械では、式を組み立てる時間のほうが描く時間より何倍も長い。場合分けを無くした短い式1つだけにし、光の跳ね返りは画面の1枚（uAO）へ先に計算しておく
const FS0 = `precision highp float; precision highp sampler2D; uniform vec3 cameraPosition;
in vec3 vWP,vN; in vec2 vU; out vec4 o; uniform vec3 uCol,uEm,uHas,uSC,uSD,uFlatTop,uFlatBot; uniform vec4 uK,uTT,uPT; uniform sampler2D tT,tP,tS,uAO; uniform mat4 uSM; uniform vec2 uRes,uSB; uniform float uGIOn;
void main(){ vec3 n=normalize(vN); n*=dot(n,cameraPosition-vWP)<0.?-1.:1.; vec3 a=mix(uCol,texture(tP,vU*uPT.xy+uPT.zw).rgb,uHas.y)*mix(vec3(1.),texture(tT,vU*uTT.xy).rgb*2.,uHas.x); vec4 g=texture(uAO,gl_FragCoord.xy/uRes); vec3 E=mix(mix(uFlatBot,uFlatTop,n.y*.5+.5)*mix(g.a,1.,uHas.z),g.rgb,uGIOn);
 vec3 c=(uSM*vec4(vWP+n*uSB.x,1.)).xyz; vec2 s=vec2(textureSize(tS,0)),q=c.xy*s-.5,f=fract(q),b=(floor(q)+.5)/s,e=1./s; const vec4 U=vec4(1.,1./256.,1./65536.,1./16777216.)*255./256.; vec4 z=vec4(dot(texture(tS,b),U),dot(texture(tS,b+vec2(e.x,0.)),U),dot(texture(tS,b+vec2(0.,e.y)),U),dot(texture(tS,b+e),U)),d=step(vec4(c.z-uSB.y),z); vec3 w=step(abs(c-.5),vec3(.5)); float h=mix(1.,mix(mix(d.x,d.y,f.x),mix(d.z,d.w,f.x),f.y),w.x*w.y*w.z); vec3 S=uSC*max(dot(n,uSD),0.)*h;
 vec3 r=(a*(1.-uK.y)*(E+S)+mix(vec3(.04),a,uK.y)*E*(1.-uK.x*.5)*step(uK.x,.7))*.3183+uEm*mix(vec3(1.),a,uHas.y); float k=uK.z+(1.-uK.z)*.12; o=mix(vec4(r,1.),vec4(r*uK.z+(k-uK.z)*.5,k),uHas.z); }`;
// 光の跳ね返りを、画面に写っている面ごとに1回だけ計算する（GPUの無い機械用）
export const SCREEN_GI = `precision highp float; precision highp sampler2D;
#define texture2D texture
in vec2 vUv; out vec4 o; uniform sampler2D tN,tD,tA; uniform mat4 uIP,uCW; uniform vec3 uFlatTop,uFlatBot;
${GI_GLSL}
void main(){ vec4 q=uIP*vec4(vUv*2.-1.,texture(tD,vUv).r*2.-1.,1.); vec3 p=(uCW*vec4(q.xyz/q.w,1.)).xyz,n=normalize(mat3(uCW)*(texture(tN,vUv).xyz*2.-1.)); float c,ao=texture(tA,vUv).r; vec3 e=giK(p+n*.03,n,1.2,c); o=vec4(mix(mix(uFlatBot,uFlatTop,n.y*.5+.5)*.5,e,smoothstep(.02,.3,c))*ao,ao); }`;
// 太陽の向き・色・影の図は、部屋でも見本でも使うので1か所にまとめて渡す
const L = { uSC: { value: new THREE.Vector3() }, uSD: { value: new THREE.Vector3(0, 1, 0) }, uSM: { value: new THREE.Matrix4() }, uSB: { value: new THREE.Vector2(-1, 0) }, tS: { value: null } };
const twin = new WeakMap(); let blank = null;
function make(m, soft) {
  blank ||= (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })(); const d = m.userData.def, q = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: soft ? FS0 : FS, side: soft ? THREE.DoubleSide : m.side, uniforms: { uCol: { value: new THREE.Color() }, uEm: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector4() }, uHas: { value: new THREE.Vector3() }, tT: { value: blank }, tP: { value: blank }, uTT: { value: new THREE.Vector4(1, 1, 0, 0) }, uPT: { value: new THREE.Vector4(1, 1, 0, 0) }, ...L } }); for (const k of ['uG0', 'uG1', 'uG2', 'uG3', 'uGMin', 'uGSize', 'uAO', 'uRes', 'uGIOn', 'uFlatTop', 'uFlatBot', 'uBoxMax']) q.uniforms[k] = U[k];
  if (d.glass) { q.transparent = true; q.depthWrite = false; q.blending = THREE.CustomBlending; q.blendSrc = THREE.OneFactor; q.blendDst = THREE.OneMinusSrcAlphaFactor; } m.addEventListener('dispose', () => q.dispose()); twin.set(m, q); return q;
}
function sync(m, soft) {
  const q = twin.get(m) || make(m, soft), u = q.uniforms, d = m.userData.def, p = m.userData.u; if (!soft) q.side = m.side; q.shadowSide = m.shadowSide ?? (soft && m.side === THREE.FrontSide ? THREE.BackSide : null); u.uCol.value.copy(m.color); u.uK.value.set(m.roughness, d.m || 0, d.glass ? m.opacity : 1, 0); const e = m.emissive ? m.emissiveIntensity : 0; u.uEm.value.set(m.emissive.r * e, m.emissive.g * e, m.emissive.b * e);
  const pat = p.uPat.value, pr = !d.tint && m.map; if (soft) for (const t of [pat, pr]) if (t && t.anisotropy > 1) t.anisotropy = 1; u.uHas.value.set(d.tint ? 1 : 0, pat || pr ? 1 : 0, d.glass ? 1 : 0); if (d.tint) { const t = tex(soft && d.lay && d.bake ? m.userData.kind : d.tint); u.tT.value = t.tint; u.uTT.value.set(1 / t.tile[0], 1 / t.tile[1], 0, 0); }
  if (pat) { u.tP.value = pat; u.uPT.value.set(p.uPatT.value.x, p.uPatT.value.y, 0, 0); } else if (pr) { u.tP.value = pr; u.uPT.value.set(pr.repeat.x, pr.repeat.y, pr.offset.x, pr.offset.y); } return q;
}
// root の中の材質を軽い物へ替えて fn を動かし、終わったら戻す。sun=太陽の灯り（影の図つき）
export function withLite(root, sun, soft, fn) {
  const was = [], c = sun.color, k = sun.intensity * (1 - 0.5 * (U.uDap?.value.x || 0)), sh = sun.shadow; // 木もれ日は平均の明るさだけ合わせる
  L.uSC.value.set(c.r * k, c.g * k, c.b * k); L.uSD.value.copy(sun.position).sub(sun.target.position).normalize(); L.uSM.value = sh.matrix; L.tS.value = sh.map ? sh.map.texture : blank; L.uSB.value.set(sh.map ? sh.normalBias : -1, sh.map ? Math.max(0.0004, -sh.bias) : 1e3);
  root.traverse((o) => { const m = o.material; if (!m || !m.userData?.def) return; was.push([o, m, o.visible]); if (o.userData.fur) o.visible = false; else o.material = sync(m, soft); }); if (blank && !L.tS.value) L.tS.value = blank; try { return fn(); } finally { for (const [o, m, v] of was) { o.material = m; o.visible = v; } }
}
