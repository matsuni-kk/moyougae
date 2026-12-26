// 全体のまとめ役。部屋のJSONを画面へ映し、操作のたびに履歴へ積む
import { Engine } from './engine.js';
import { buildItem, DEFS } from './kit.js';
import { THEMES } from './theme.js';
import { lookOf, RECIPES } from './look.js';
import { dayAt } from './light.js';
import { Thumbs } from './thumb.js';
import { Editor } from './edit.js';
import { UI } from './ui.js';
import { clone, make, sane, uid } from './state.js';
import { ROOMS } from './rooms.js';
import './items/all.js';

const KEY = 'moyougae.v1', store = { get() { try { return localStorage.getItem(KEY); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, v); return true; } catch { return false; } } }; // 埋め込み先によっては保存が禁止されているので、使えなくても止めない
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class App {
  constructor(root, boot = {}) {
    this.root = root; this.canvas = document.createElement('canvas'); this.canvas.className = 'stage'; root.append(this.canvas); this.E = new Engine(this.canvas, { fast: !boot.still }); this.T = new Thumbs(this.E); this.E.riders = (id) => { const o = []; const go = (k) => this.S.items.forEach((i) => { if (i.on === k && !o.includes(i.id)) { o.push(i.id); go(i.id); } }); go(id); return o; }; this.S = null; this.sel = null; this.surf = null; this.hist = []; this.fut = []; this.queue = []; this.jobs = []; this.last = 0; this.quietAt = 0;
    const saved = boot.room ? null : store.get(); let s = null; try { s = boot.room ? sane(boot.room) : saved ? sane(JSON.parse(saved)) : null; } catch {} this.first = true; this.S = s || ROOMS[0].make(); if (!s && !boot.room && !boot.still && !this.E.soft && !matchMedia('(prefers-reduced-motion: reduce)').matches) { this.intro = { a: 6.4, b: this.S.light.time, k: 0, dur: 4.6 }; this.S.light.time = 6.4; const end = () => { if (this.intro) this.intro.k = 1; }; root.addEventListener('pointerdown', end, { once: true, capture: true }); root.addEventListener('keydown', end, { once: true, capture: true }); } this.locked = !!boot.locked;
    this.rooms = ROOMS; this.ed = new Editor(this); this.ui = new UI(this); this.layout(); this.snap0 = JSON.stringify(this.S); this.sync(true); this.E.fit(); this.E.sph.dist = this.E.goal.dist * 1.02; addEventListener('resize', () => this.layout()); if (window.ResizeObserver) new ResizeObserver(() => this.layout()).observe(root);
    // スマホで別のアプリへ移った時などに、ブラウザがGPUとの接続を切ることがある。戻ったら描き直し、戻らなければ知らせる
    this.canvas.addEventListener('webglcontextlost', () => { this.gone = true; clearInterval(this.gt); let k = 0; this.gt = setInterval(() => { if (document.hidden || ++k < 8) return; clearInterval(this.gt); this.ui.toast('画面の表示が止まりました', ...(this.keeps === false ? ['ファイルに残す', () => this.ui.open('save')] : ['開き直す', () => location.reload()])); }, 1000); });
    this.canvas.addEventListener('webglcontextrestored', () => { clearInterval(this.gt); this.gone = false; this.E.revive(); });
    addEventListener('keydown', (e) => this.key(e)); document.addEventListener('visibilitychange', () => { this.last = 0; }); setInterval(() => this.follow(), 20000); this.follow(); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  theme() { return { ...THEMES[this.S.theme], H: this.S.room.h }; }
  item(id) { return this.S.items.find((i) => i.id === id); }
  layout() { const r = this.root.getBoundingClientRect(), w = Math.max(240, r.width), h = Math.max(240, r.height); if (w !== this.E.cssW || h !== this.E.cssH) { this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px'; this.E.resize(w, h); } this.ui?.arrange(); }
  // ---- 状態を画面へ ----
  shapeKey(it) { return JSON.stringify([it.type, it.seed, it.params, it.slots, it.image ? it.image.length : 0, this.S.theme, this.S.room.h]); }
  pose(it, b = this.E.items.get(it.id)) { if (!b) return; const { w, d } = this.S.room, g = b.group; if (DEFS[it.type].place === 'wall') { if (it.wall === 'L') { g.position.set(-w / 2 + 0.002, it.y, it.z); g.rotation.y = Math.PI / 2; } else { g.position.set(it.x, it.y, -d / 2 + 0.002); g.rotation.y = 0; } } else { g.position.set(it.x, it.y + (DEFS[it.type].place === 'surface' ? 0.0006 : 0), it.z); g.rotation.y = it.r; } b.inst = it; g.updateMatrixWorld(true); }
  posed(it) { this.pose(it); this.E.itemsChanged(14); this.ui.follow(); }
  sync(all) {
    const S = this.S, E = this.E, L = S.light; const rk = JSON.stringify(S.room); if (rk !== this.rk) { const big = !this.rk || [S.room.w, S.room.d, S.room.h].join() !== this.rs; this.rk = rk; this.rs = [S.room.w, S.room.d, S.room.h].join(); E.setRoom(clone(S.room)); if (big) E.fit(); }
    const lk = JSON.stringify(L); if (lk !== this.lk || all) { this.lk = lk; E.lampMode = L.lamps.mode; E.lampBoost = L.lamps.dim ?? 1; E.lampK = L.lamps.k; const sun = L.sun || {}; if (JSON.stringify(sun) !== JSON.stringify(E.sunSet)) E.sunSet = clone(sun); E.setTime(L.time, L.weather); E.setLook(lookOf(L.look, L.tweak)); if (E.open !== L.open) E.setOpen(L.open); this.ui?.tint(); }
    const seen = new Set(); for (const it of S.items) { seen.add(it.id); const cur = E.items.get(it.id), k = this.shapeKey(it); if (!cur || cur.key !== k) { if (all && !this.first) this.build(it.id); else if (!this.queue.includes(it.id)) this.queue.push(it.id); if (cur) this.pose(it, cur); } else this.pose(it, cur); } for (const id of [...E.items.keys()]) if (!seen.has(id)) E.removeItem(id); this.queue = this.queue.filter((id) => seen.has(id)); { const ik = this.rk + JSON.stringify(S.items, (k, v) => (k === 'image' ? v?.length : v)); if (ik !== this.ik || all) { this.ik = ik; E.itemsChanged(6); } } // 光だけを変えた時は、家具の計算をやり直さない
    if (this.sel && !seen.has(this.sel)) this.select(null);
  }
  build(id) {
    const it = this.item(id); if (!it) return; if (it.image && !it._img) { const im = new Image(); im.onload = () => { Object.defineProperty(it, '_img', { value: im, configurable: true }); this.build(id); }; im.onerror = () => { delete it.image; this.build(id); }; im.src = it.image; if (this.E.items.has(id)) return; }
    let b; try { b = buildItem(it, this.theme()); } catch (e) { if (this.lost()) this.queue.push(id); else console.error(it.type, e); return; } if (!b) return; b.key = this.shapeKey(it); const old = this.E.items.has(id); if (old) this.E.removeItem(id); if (it.fit && this.fit(it, b)) return; this.pose(it, b); this.E.addItem(b); if (old && DEFS[it.type].surface) for (const k of this.ed.kids(id)) this.settle(k);
  }
  // お手本の部屋だけで使う置き方。fit:'in'=部屋からはみ出さない、'R'|'L'=その壁にぴったり寄せる、'on'=親の台から見た位置(x,z)と向きで載せる、'win'=窓に掛ける
  fit(it, b) {
    this.fitted = true; const { w, d } = this.S.room, H = Math.PI / 2, f = it.fit; if (f === 'in') this.ed.keepIn(it, b, false); else if (f === 'on') { const p = this.item(it.on), q = this.E.items.get(it.on); if (!p) { delete it.fit; delete it.on; return false; } if (!q) { this.fits = (this.fits || 0) + 1; if (this.fits < 400) this.queue.push(it.id); return true; } const c = Math.cos(p.r), s = Math.sin(p.r), x = it.x, z = it.z; it.x = p.x + x * c + z * s; it.z = p.z - x * s + z * c; it.r += p.r; q.group.updateMatrixWorld(true); it.y = this.ed.topAt(it.on, it.x, it.z) ?? 0; }
    else if (f === 'win') { delete it.fit; this.ed.spot(it, b); b.dispose(); this.build(it.id); return true; } else if (f === 'R') { it.r = 0; it.z = -d / 2 - b.box.min.z + 0.015; } else { it.r = H; it.x = -w / 2 - b.box.min.z + 0.015; } delete it.fit; return false;
  }
  settle(k) { const t = k.on && this.ed.topAt(k.on, k.x, k.z); if (t != null) { k.y = t; this.pose(k); } }
  // ---- 履歴 ----
  commit() { const now = JSON.stringify(this.S); if (now === this.snap0) return; this.hist.push(this.snap0); if (this.hist.length > 80) this.hist.shift(); this.fut = []; this.snap0 = now; this.save(); this.ui.hist(); }
  change(fn, live) { fn(this.S); this.sync(); if (!live) this.commit(); this.ui.refresh(live); }
  undo(back = true) { const a = back ? this.hist : this.fut, b = back ? this.fut : this.hist; if (!a.length) return; b.push(this.snap0); this.snap0 = a.pop(); const auto = this.S.light.auto; this.S = JSON.parse(this.snap0); this.S.light.auto = auto && this.S.light.auto; this.sync(); this.save(); this.ui.hist(); this.ui.refresh(); }
  save() { clearTimeout(this.st); this.st = setTimeout(() => { this.keeps = store.set(JSON.stringify(this.S)); if (!this.keeps && !this.locked && !this.told && this.hist.length > 2) { this.told = 1; setTimeout(() => this.ui.toast('この画面では自動保存ができません', 'ファイルに残す', () => this.ui.open('save')), 1500); } }, 300); }
  replace(S, msg) { this.intro = null; this.first = true; this.S = S; this.queue = []; this.select(null); this.sync(); this.ed.reset(); this.commit(); this.ui.refresh(); if (msg) this.ui.toast(msg, '元に戻す', () => this.undo()); }
  // ---- 選ぶ・足す・消す ----
  select(id, o = {}) { if (id === this.sel && !o.force) { if (id) this.ui.openItem(o); return; } this.sel = id; this.surf = id ? null : this.surf; this.E.sel = id; this.E.repaint(); this.E.idle = false; if (id) this.ui.openItem(o); else this.ui.closeItem(); this.ui.follow(); }
  tapRoom(q, p) { if (this.sel) { this.select(null); return; } if (this.locked || !q) return; this.ui.tapRoom(q, p); }
  dragging(v) { this.root.classList.toggle('dragging', v); if (!v) this.ui.follow(); }
  add(type, seed, extra = {}) { const it = { id: uid(), type, seed, x: 0, y: 0, z: 0, r: 0, ...extra }; this.S.items.push(it); let b; try { b = buildItem(it, this.theme()); } catch (e) { console.error(type, e); this.S.items.pop(); return null; } this.ed.spot(it, b); b.key = this.shapeKey(it); if (it.type === 'curtain') { b.dispose(); this.build(it.id); } else { this.pose(it, b); this.E.addItem(b); } this.commit(); this.select(it.id); this.ui.refresh(); return it; }
  copy(id = this.sel) { const it = this.item(id); if (!it) return; const q = clone(it); q.id = uid(); delete q.on; const b = this.E.items.get(id), f = this.ed.foot(b, it.r), pl = DEFS[it.type].place, w = f.x1 - f.x0; if (pl === 'wall') { if (q.wall === 'R') q.x += b.box.max.x - b.box.min.x + 0.08; else q.z -= b.box.max.x - b.box.min.x + 0.08; } else { q.x += w + 0.05; if (q.x + f.x1 > this.S.room.w / 2) q.x = it.x - w - 0.05; if (it.on) { q.on = it.on; const t = this.ed.topAt(it.on, q.x, q.z); if (t == null) { q.x = it.x; q.z = it.z + 0.05; } } } this.S.items.push(q); this.build(q.id); const nb = this.E.items.get(q.id); if (pl !== 'wall' && pl !== 'surface') this.ed.keepIn(q, nb, false); if (q.on) this.settle(q); this.pose(q); this.commit(); this.select(q.id); }
  remove(id = this.sel) { const it = this.item(id); if (!it) return; const gone = new Set([id]); for (let k = 0; k < 3; k++) this.S.items.forEach((i) => { if (gone.has(i.on)) gone.add(i.id); }); this.S.items = this.S.items.filter((i) => !gone.has(i.id)); this.select(null); this.sync(); this.commit(); this.ui.refresh(); this.ui.toast(gone.size > 1 ? `上に載っていた${gone.size - 1}点も一緒に片付けました` : `${DEFS[it.type].name}を片付けました`, '元に戻す', () => this.undo()); }
  setItem(fn, live) { const it = this.item(this.sel); if (!it) return; fn(it); const b = this.E.items.get(it.id); if (!b || b.key !== this.shapeKey(it)) { if (live) { if (!this.queue.includes(it.id)) this.queue.unshift(it.id); } else { this.queue = this.queue.filter((q) => q !== it.id); this.build(it.id); this.pose(it); const nb = this.E.items.get(it.id); if (nb && !['wall', 'surface'].includes(DEFS[it.type].place)) { this.ed.keepIn(it, nb, false); this.pose(it); } } } else { this.pose(it); this.E._light(); this.E.touched(5); } if (!live) this.commit(); this.ui.follow(); }
  // ---- 光 ----
  light(fn, live) { this.change((S) => fn(S.light, S), live); }
  recipe(id) { const r = RECIPES.find((x) => x.id === id); if (!r) return; this.light((l, S) => { if (r.view) { l.own ??= S.room.view || 'trees'; S.room.view = r.view; } else if (l.own) { S.room.view = l.own; delete l.own; } l.auto = false; l.time = r.time; l.weather = r.weather; l.look = r.look; l.tweak = clone(r.tweak || {}); l.sun = r.sun ? clone(r.sun) : null; l.open = r.open ?? true; l.recipe = r.id; }); }
  now() { const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
  follow() { if (!this.S.light.auto || this.flow || this.intro) return; const t = Math.round(this.now() * 60) / 60; if (Math.abs(t - this.S.light.time) > 0.01) { this.S.light.time = t; this.sync(); this.save(); this.snap0 = JSON.stringify(this.S); this.ui.refresh(true); } }
  // 1日を早送りで流す
  play(v) { this.flow = v ? { t: this.S.light.time } : null; if (!v) this.commit(); this.ui.refresh(); }
  key(e) {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range') return; const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(); if (m && k === 'z') { e.preventDefault(); this.undo(!e.shiftKey); return; } if (m && k === 'y') { e.preventDefault(); this.undo(false); return; } if (this.locked) return; if (m && k === 'd' && this.sel) { e.preventDefault(); this.copy(); return; } if (m) return;
    if (k === 'escape') { if (this.sel) this.select(null); else this.ui.open(null); return; } if (!this.sel || document.activeElement?.type === 'range') return; const it = this.item(this.sel); if (k === 'delete' || k === 'backspace') { e.preventDefault(); this.remove(); } else if (k === 'r') { this.ed.rotate(it.id, ((e.shiftKey ? -1 : 1) * Math.PI) / 4); this.commit(); } else if (k.startsWith('arrow') && DEFS[it.type].place !== 'wall') { e.preventDefault(); const a = this.E.sph.az, q = { arrowup: [-Math.sin(a), -Math.cos(a)], arrowdown: [Math.sin(a), Math.cos(a)], arrowleft: [-Math.cos(a), Math.sin(a)], arrowright: [Math.cos(a), -Math.sin(a)] }[k], ax = Math.abs(q[0]) >= Math.abs(q[1]) - 1e-6 ? [Math.sign(q[0]), 0] : [0, Math.sign(q[1])], x = it.x, z = it.z; it.x += ax[0] * 0.05; it.z += ax[1] * 0.05; if (DEFS[it.type].place !== 'surface') this.ed.keepIn(it, this.E.items.get(it.id), false); this.ed.carry(it, it.x - x, it.z - z); if (it.on) this.settle(it); this.posed(it); this.commit(); }
  }
  // 手が空いた時にだけ行う重い仕事（光の見本など）
  job(key, fn) { this.jobs = this.jobs.filter((j) => j.key !== key); this.jobs.push({ key, fn }); }
  loop(t) {
    requestAnimationFrame(this.loop); if (document.hidden || this.movie || this.gone || this.lost()) return; try { this.tick(t); } catch (e) { if (!this.lost()) throw e; } // 切れたコマは飛ばす。戻った時に描き直す
  }
  lost() { return this.E.r.getContext().isContextLost(); }
  tick(t) {
    const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0.016; if (this.last) this.E.pace(t - this.last); this.last = t; const E = this.E;
    if (this.queue.length) { const s = performance.now(); while (this.queue.length && performance.now() - s < (this.first ? (E.soft ? 200 : 34) : 20)) this.build(this.queue.shift()); if (!this.queue.length) { this.first = false; if (this.fitted) { this.fitted = false; this.snap0 = JSON.stringify(this.S); this.save(); } } E.idle = false; if (E.soft && this.queue.length) return; }
    if (E.lite && !this.queue.length) E.full(); // 家具がそろったら、どの開き方でも本番の質感へ
    if (this.flow) { this.flow.t = (this.flow.t + dt * 0.55) % 24; this.S.light.time = this.flow.t; this.S.light.auto = false; this.sync(); this.ui.refresh(true); }
    if (this.intro && !this.queue.length) this.introStep(dt);
    const show = !!(this.flow || this.intro); if (show !== !!this.showing) { this.showing = show; if (!this.ed.pt.size) E.setBusy(show); } const busy = this.ed.pt.size || this.flow || this.queue.length || this.intro, drew = E.frame(dt); if (busy) this.quietAt = t; if (drew) this.ui.follow(); if (this.wait !== null && E.n > 0 && !this.queue.length) { document.getElementById('wait')?.remove(); this.wait = null; }
    if (!busy && this.T.q.length) this.T.step(E.n > 14 ? 26 : 10); else if (!busy && this.jobs.length && (E.idle || E.n > 26) && t - this.quietAt > 350) { const j = this.jobs.shift(); try { j.fn(); } catch (e) { console.error(j.key, e); } E.idle = false; }
  }
  // 初めて開いた時だけ、朝から今の時刻まで光を動かして見せる
  introStep(dt) { const I = this.intro; I.k = Math.min(1, I.k + dt / I.dur); const q = I.k < 0.5 ? 2 * I.k * I.k : 1 - (-2 * I.k + 2) ** 2 / 2; this.S.light.time = I.a + (I.b - I.a) * q; this.sync(); this.ui.refresh(true); if (I.k >= 1) { this.intro = null; this.snap0 = JSON.stringify(this.S); this.ui.refresh(); } }
}
export function start(root, boot) { const a = (window.moyougae = new App(root, boot)); void dayAt; void make; void sleep; return a; }
