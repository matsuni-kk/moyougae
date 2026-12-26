// 家具と質感の見本。部屋とは別の小さな撮影台で1点ずつ撮る。手が空いた時に少しずつ作り、同じ物は撮り直さない
import * as THREE from 'three';
import { U, makeMat } from './mat.js';
import { buildItem } from './kit.js';
import { withLite } from './lite.js';
import { G, loft, sphere, box } from './geo.js';

const FS = `in vec2 vUv; out vec4 o; uniform sampler2D t; uniform float ex; vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,1e-6),vec3(.41666))-.055,step(.0031308,c)); }
void main(){ vec4 c=texture(t,vUv); vec3 h=c.a>.002?c.rgb/c.a*ex:vec3(0.); h=mix(h,1.-exp(-h*1.25),smoothstep(.25,1.,h)); o=vec4(enc(clamp(h,0.,1.)),c.a); }`;
export class Thumbs {
  constructor(E) {
    this.E = E; this.q = []; this.cache = new Map(); this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(20, 1, 0.1, 60); this.cam.layers.enableAll();
    // 灯りの数を部屋と同じにそろえると、同じ描画プログラムを使い回せて最初の待ちが短い
    const s = (this.sun = new THREE.DirectionalLight(0xffffff, 1)); s.color.setRGB(3.1, 2.95, 2.7); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.autoUpdate = false; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.004; s.shadow.radius = 1.6; this.scene.add(s, s.target);
    for (let k = 0; k < 4; k++) { const l = new THREE.PointLight(0xffffff, 0, 0, 2); l.castShadow = true; l.shadow.autoUpdate = false; this.scene.add(l); } this.root = new THREE.Group(); this.scene.add(this.root); this.scene.environment = E.envStudio;
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.);} ', fragmentShader: FS, uniforms: { t: { value: null }, ex: { value: 0.62 } }, depthTest: false, depthWrite: false }); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.quad.frustumCulled = false; this.qc = new THREE.Camera();
  }
  _rt(n) { if (this.n === n) return; this.n = n; this.a?.dispose(); this.b?.dispose(); this.a = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, samples: 4 }); this.b = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false }); }
  // 物(Object3D)を収まる大きさで撮って canvas にする
  shoot(obj, box3, n, o = {}) {
    const r = this.E.r, c = box3.getCenter(new THREE.Vector3()), sz = box3.getSize(new THREE.Vector3()), az = o.az ?? 0.62, el = o.el ?? 0.42; this._rt(n); this.root.clear(); this.root.add(obj); this.root.updateMatrixWorld(true);
    const f = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), rt = new THREE.Vector3(0, 1, 0).cross(f).normalize(), up = f.clone().cross(rt); let hw = 0, hh = 0; for (let k = 0; k < 8; k++) { const v = new THREE.Vector3((k & 1 ? 0.5 : -0.5) * sz.x, (k & 2 ? 0.5 : -0.5) * sz.y, (k & 4 ? 0.5 : -0.5) * sz.z); hw = Math.max(hw, Math.abs(v.dot(rt))); hh = Math.max(hh, Math.abs(v.dot(up))); }
    const R = Math.max(hw, hh, 0.03) * (o.pad || 1.1), d = R / Math.tan((this.cam.fov * Math.PI) / 360) + sz.length() / 2; this.cam.near = Math.max(0.01, d - sz.length() * 1.2); this.cam.far = d + sz.length() * 1.6; this.cam.position.copy(f).multiplyScalar(d).add(c); this.cam.lookAt(c); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const L = sz.length() * 0.62 + 0.05, sc = this.sun.shadow.camera; this.sun.position.set(-0.55, 0.95, 0.75).normalize().multiplyScalar(L * 3).add(c); this.sun.target.position.copy(c); this.sun.target.updateMatrixWorld(); sc.left = sc.bottom = -L; sc.right = sc.top = L; sc.near = 0.01; sc.far = L * 6; sc.updateProjectionMatrix(); this.sun.shadow.needsUpdate = true; r.shadowMap.needsUpdate = true;
    const gi = U.uGIOn.value, ssr = U.uSSR.value, ft = U.uFlatTop.value.clone(), fb = U.uFlatBot.value.clone(); U.uGIOn.value = 0; U.uSSR.value = 0; U.uFlatTop.value.setRGB(1.75, 1.72, 1.68); U.uFlatBot.value.setRGB(0.62, 0.6, 0.57); r.setClearColor(0, 0); r.setRenderTarget(this.a); if (this.E.lite) withLite(this.root, { color: this.sun.color, intensity: 1, position: this.sun.position, target: this.sun.target, shadow: { matrix: this.sun.shadow.matrix, map: null, normalBias: 0, bias: 0 } }, this.E.soft, () => r.render(this.scene, this.cam)); else { this.scene.environment = this.E.envStudio; r.render(this.scene, this.cam); } U.uGIOn.value = gi; U.uSSR.value = ssr; U.uFlatTop.value.copy(ft); U.uFlatBot.value.copy(fb);
    this.m.uniforms.t.value = this.a.texture; this.m.uniforms.ex.value = o.ex || 0.7; this.quad.material = this.m; r.setRenderTarget(this.b); r.render(this.quad, this.qc); const px = new Uint8ClampedArray(n * n * 4), fl = new Uint8ClampedArray(px.length); r.readRenderTargetPixels(this.b, 0, 0, n, n, px); r.setRenderTarget(null); for (let y = 0; y < n; y++) fl.set(px.subarray((n - 1 - y) * n * 4, (n - y) * n * 4), y * n * 4); this.root.clear(); const cv = document.createElement('canvas'); cv.width = cv.height = n; cv.getContext('2d').putImageData(new ImageData(fl, n, n), 0, 0); return cv;
  }
  item(inst, theme, n = 168) { const b = buildItem({ ...inst, id: '_t' }, theme); if (!b) return null; b.shades.forEach((m) => { m.emissive.copy(m.userData.base); m.emissiveIntensity = 0.8; }); const pl = b.def.place, cv = this.shoot(b.group, b.box, n, { ex: 1.02, ...(pl === 'rug' ? { el: 0.9, az: 0.4 } : pl === 'wall' ? { az: 0.35, el: 0.12 } : {}) }); b.dispose(); return cv; }
  swatch(kind, color, pat, n = 96) {
    const flat = ['plank', 'herring', 'tile', 'check', 'tatami'].includes(kind) || pat; if (!this.gB) { this.gB = sphere(0.13, 40).t(0, 0.13, 0).toBuffer(); this.gF = box(0.62, 0.02, 0.62, 0.004).toBuffer(); }
    const m = makeMat(kind, color, pat ? { pat } : {}), me = new THREE.Mesh(flat ? this.gF : this.gB, m); me.castShadow = me.receiveShadow = true; if (m.userData.base) { m.emissive.copy(m.userData.base); m.emissiveIntensity = 0.8; } const bx = flat ? new THREE.Box3(new THREE.Vector3(-0.2, 0, -0.2), new THREE.Vector3(0.2, 0.01, 0.2)) : new THREE.Box3().setFromObject(me); const cv = this.shoot(me, bx, n, flat ? { el: 1.45, az: 0.0, pad: 0.95 } : { pad: 0.74, el: 0.34, ex: 0.86 }); m.dispose(); return cv;
  }
  // 見本を頼む。出来たら canvas(el) に描く。key が同じなら作り置きを使う
  ask(el, key, make) { const hit = this.cache.get(key); el._key = key; if (hit) return this._put(el, hit); this.q.push({ el, key, make }); }
  _put(el, cv) { el.width = cv.width; el.height = cv.height; el.getContext('2d').drawImage(cv, 0, 0); el.classList.add('ok'); }
  // 1コマに使ってよい時間の分だけ進める
  step(ms) { const t = performance.now(); let did = false; while (this.q.length && performance.now() - t < ms) { const j = this.q.shift(); if (j.el._key !== j.key || !j.el.isConnected) continue; let cv = this.cache.get(j.key); if (!cv) { try { cv = j.make(); } catch (e) { console.error('見本 ' + j.key + ' ' + e.message); continue; } if (!cv) continue; this.cache.set(j.key, cv); if (this.cache.size > 900) this.cache.delete(this.cache.keys().next().value); did = true; } this._put(j.el, cv); } return did; }
}
void G; void loft;
