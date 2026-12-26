// 家具の仕組み。1つの家具 = 形の決まり(params) + 色と質感の持ち場(slots) + 種(seed)。種を変えると別の形になる。
import * as THREE from 'three';
import { G, rng, clamp } from './geo.js';
import { makeMat, MATS, CHOICES, furOf } from './mat.js';

export const DEFS = {};
export const CATS = ['座る', '置く', 'しまう', '寝る', '灯す', '敷く', '育てる', '飾る', '小物', '壁'];
// slots: {名前: {label, set:選べる質感の組, role:配色での役割, kinds:[初期の質感候補]}}
export function def(id, d) { d.id = id; DEFS[id] = d; }
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
// 数の幅 / 選択肢 / 切り替え
export const num = (label, a, b, step = 0.01, bias) => ({ t: 'num', label, a, b, step, bias });
export const opt = (label, o, w) => ({ t: 'opt', label, o, w });

export function resolve(d, inst) {
  const P = {}; for (const [k, s] of Object.entries(d.params || {})) { const r = rng((inst.seed | 0) ^ hash(k)); if (s.t === 'num') { let v = r(); if (s.bias) v = v ** s.bias; v = s.a + (s.b - s.a) * v; P[k] = clamp(Math.round(v / s.step) * s.step, s.a, s.b); } else { const ks = Object.keys(s.o); if (s.w) { let q = r() * s.w.reduce((a, b) => a + b, 0), i = 0; while (i < ks.length - 1 && (q -= s.w[i]) > 0) i++; P[k] = ks[i]; } else P[k] = r.pick(ks); } if (inst.params && k in inst.params) P[k] = inst.params[k]; }
  return P;
}
// 質感を選んだ結果に色の持ち場を合わせる。石に木の色、金属に布の色が付かないようにする
const roleFor = (k, r) => (['marble', 'terrazzo', 'concrete'].includes(k) ? (r === 'pot' ? r : 'stone') : ['metal', 'brushed'].includes(k) ? (r === 'dark' ? r : 'metal') : ['wood', 'rattan', 'cane'].includes(k) ? (r === 'wood2' || r === 'dark' ? r : 'wood') : r);
export function slotLook(d, inst, name, theme) {
  const s = d.slots[name], o = inst.slots?.[name] || {}, r = rng((inst.seed | 0) ^ hash('s' + name)); const fav = theme.kinds?.[s.role]; let k = o.k; if (!k) { const by = s.by?.[resolve(d, inst).form], c = by || s.kinds || CHOICES[s.set]; k = fav && (c.includes(fav) || (s.free && !by)) && r() < 0.75 ? fav : r.pick(c); } // by:形ごとの候補（布の座に石を当てない）
  let c = o.c; if (!c) { const pal = theme.c[roleFor(k, s.role)] || theme.c.main; c = Array.isArray(pal) ? r.pick(pal) : pal; if (s.color) c = s.color; }
  // 模様。p:模様の名前 pc:2色目以降 ps:大きさの倍率
  const p = o.p === undefined ? s.p : o.p, pal2 = [...new Set([...(theme.c.rug || []), theme.c.textile])].filter((x) => x !== c); return { k, c, p: p && p !== 'none' ? p : null, pc: o.pc || pal2.slice(0, 3), ps: o.ps || 1, cs: o.cs };
}
export class B {
  constructor(P, R, look, theme) { this.P = P; this.R = R; this.look = look; this.theme = theme; this.parts = {}; this.lamps = []; this.dyn = []; this.prints = {}; }
  add(slot, ...gs) { (this.parts[slot] ||= new G()).add(...gs.flat(9)); return this; }
  light(p, i, o = {}) { this.lamps.push({ p: new THREE.Vector3(...p), i, r: o.r ?? 0.05, k: o.k ?? 2700, shadow: o.shadow, gi: o.gi ?? 1, cup: o.cup }); return this; }
  // 絵柄。draw(ctx,w,h,R,色) を呼び、面のUV(0..1)に貼る
  print(slot, w, h, draw, size) { this.prints[slot] = { w, h, draw, size }; return this; }
  spin(slot, g, key, at) { this.dyn.push({ slot, g, key, at }); return this; } // 時計の針など
}
const sampleMesh = (g) => { const P = g.p, I = g.i, out = [], st = 0.034 * 0.034; let s = 1; const rnd = () => ((s = Math.imul(s, 48271) & 0x7fffffff) / 0x7fffffff); let carry = 0, pick = 0; for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); carry += ar; pick += ar; const n = Math.floor(pick / (st * 0.5)); if (!n) continue; pick -= n * st * 0.5; const w = carry / n; carry = 0; for (let j = 0; j < n; j++) { let p = rnd(), q = rnd(); if (p + q > 1) { p = 1 - p; q = 1 - q; } out.push(P[a] + ux * p + vx * q, P[a + 1] + uy * p + vy * q, P[a + 2] + uz * p + vz * q, w); } } return new Float32Array(out); };

export const patOf = (lk) => (lk.p ? { id: lk.p, colors: [lk.c, ...(lk.pc || [])], scale: lk.ps || 1 } : null);
// 床や台に置く物は、いちばん低い点がわずかに浮いていたら床まで下ろす（影が離れて浮いて見えるのを防ぐ）
export function ground(b, d) { if (d.place && d.place !== 'floor' && d.place !== 'surface') return; let lo = 9; for (const g of Object.values(b.parts)) for (let k = 1; k < g.p.length; k += 3) lo = Math.min(lo, g.p[k]); if (!(lo > 0.0004 && lo < 0.03)) return; for (const g of Object.values(b.parts)) g.t(0, -lo, 0); for (const l of b.lamps) l.p.y -= lo; for (const q of b.dyn) if (Array.isArray(q.at)) q.at[1] -= lo; }
export function buildItem(inst, theme) {
  const d = DEFS[inst.type]; if (!d) return null; const P = resolve(d, inst), R = rng((inst.seed | 0) * 7 + 3), look = {}; for (const n of Object.keys(d.slots)) look[n] = slotLook(d, inst, n, theme);
  const b = new B(P, R, look, theme); b.H = theme.H; d.build(b, P, R); ground(b, d); const group = new THREE.Group(); group.userData.id = inst.id; const samples = [], mats = {}, shades = [], tex = [], hands = [], furs = [], screens = [];
  const ov = inst.place ?? d.place; for (const [n, g] of Object.entries(b.parts)) { if (!g.i.length) continue; const s = d.slots[n], lk = look[n]; const m = makeMat(b.prints[n] ? (s.gloss ? 'printgloss' : 'print') : lk.k, b.prints[n] ? '#ffffff' : lk.c, { ...(s.mat || {}), pat: patOf(lk) }); mats[n] = m;
    if (b.prints[n]) { const { w, h, draw } = b.prints[n], cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'); if (inst.image && s.image) { const im = inst._img; if (im) { const k = Math.max(w / im.width, h / im.height); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k); } } else draw(cx, w, h, rng((inst.seed | 0) + 77), look); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const sz = b.prints[n].size; if (sz) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / sz[0], -1 / sz[1]); t.offset.set(0.5, 0.5); } m.map = t; tex.push(t); if (s.screen) { m.emissiveMap = t; m.emissive.set('#ffffff'); m.emissiveIntensity = 0; screens.push(m); } if (s.weave) { const q = makeMat(s.weave, '#ffffff'); m.normalMap = q.normalMap; m.normalScale.set(0.9, 0.9); } }
    const me = new THREE.Mesh(g.toBuffer(), m); me.name = n; const df = MATS[lk.k] || {}; const glow = !!df.shade; if (glow) shades.push(m); me.castShadow = !(glow || df.glass || s.noShadow); me.receiveShadow = true; if (df.glass) { me.layers.set(1); me.renderOrder = 3; } group.add(me); if (df.fur && !b.prints[n]) { const f = furOf(me.geometry, lk.k, lk.c, patOf(lk)); if (f) { f.name = n + '_fur'; f.castShadow = false; f.receiveShadow = true; f.userData.fur = 1; f.raycast = () => {}; group.add(f); furs.push(f); } } if (!glow && !df.glass && ov !== 'none') samples.push({ g, m, print: !!b.prints[n] }); }
  for (const h of b.dyn) { const m = mats[h.slot] || (mats[h.slot] = makeMat(look[h.slot].k, look[h.slot].c)); const me = new THREE.Mesh(h.g.toBuffer(), m); me.castShadow = false; me.userData.key = h.key; const pv = new THREE.Group(); pv.add(me); if (h.at) pv.position.set(...h.at); group.add(pv); hands.push({ o: pv, key: h.key }); }
  let bb = new THREE.Box3(); group.children.forEach((c) => { if (c.geometry && !c.userData.fur) { c.geometry.computeBoundingBox(); bb.union(c.geometry.boundingBox); } }); let cache = null;
  return { inst, def: d, furs, screens, P, look, group, lamps: b.lamps, mats, shades, hands, glow: d.glow, box: bb, tris: samples.reduce((a, s) => a + s.g.i.length / 3, 0), samples() { cache ||= samples.map((s) => sampleMesh(s.g)); return samples.map((s, k) => ({ pts: cache[k], rgb: s.print ? [0.42, 0.38, 0.34] : [s.m.color.r, s.m.color.g, s.m.color.b] })); }, dispose() { group.traverse((o) => o.geometry?.dispose()); Object.values(mats).forEach((m) => m.dispose()); furs.forEach((f) => f.material.dispose()); tex.forEach((t) => t.dispose()); } };
}
