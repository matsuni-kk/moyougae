// 部屋の中身は1つのJSONで持つ。保存・元に戻す・共有・書き出しはすべてこの形を使う
import { THEMES } from './theme.js';
import { DEFS } from './kit.js';
export const clone = (o) => JSON.parse(JSON.stringify(o));
let n = 0; export const uid = () => 'i' + Date.now().toString(36).slice(-5) + (n++).toString(36);
const LIGHT = { time: 14, auto: false, weather: 'clear', look: 'clean', tweak: {}, sun: null, open: true, lamps: { mode: 'auto', dim: 1 } };
export function roomOf(theme, o = {}) { return { w: 5, d: 5, h: 2.7, view: 'trees', win: [{ wall: 'R', style: 'grid', s: 0.8 }, { wall: 'L', style: 'grid', s: 0.2 }], ...clone(THEMES[theme].room), ...o }; }
export function make(theme, room, items, light = {}, name = 'わたしの部屋') { const ids = {}; const its = items.map((it) => { const { key, on, ...q } = it, id = uid(); if (key) ids[key] = id; return { seed: 1, x: 0, y: 0, z: 0, r: 0, ...q, id, ...(on ? { on } : {}) }; }); its.forEach((it, k) => { if (it.on) { it.on = ids[it.on]; if (items[k].y == null) it.fit = 'on'; } if (!it.on) delete it.on; }); return { v: 1, name, theme, room: roomOf(theme, room), items: its, light: { ...clone(LIGHT), ...light } }; }
// 外から読み込んだ物を、壊れていても動く形に直す
export function sane(q) {
  if (!q || typeof q !== 'object') return null; const th = THEMES[q.theme] ? q.theme : 'kissa', num = (v, d, a, b) => (Number.isFinite(+v) && v !== null ? Math.min(b, Math.max(a, +v)) : d); const r = { ...roomOf(th), ...(q.room || {}) }; r.w = num(r.w, 5, 3, 8); r.d = num(r.d, 5, 3, 8); r.h = num(r.h, 2.7, 2.2, 3.6); r.win = Array.isArray(r.win) ? r.win.slice(0, 6) : [];
  const items = (Array.isArray(q.items) ? q.items : []).filter((i) => i && DEFS[i.type]).slice(0, 160).map((i) => ({ ...i, id: String(i.id || uid()), seed: num(i.seed, 1, -2147483648, 2147483647) | 0, x: num(i.x, 0, -5, 5), y: num(i.y, 0, -1, 4), z: num(i.z, 0, -5, 5), r: num(i.r, 0, -99, 99) })); const ids = new Set(items.map((i) => i.id)); items.forEach((i) => { if (i.on && !ids.has(i.on)) delete i.on; });
  const l = { ...clone(LIGHT), ...(q.light || {}) }; l.time = num(l.time, 14, 0, 24); l.lamps = { ...LIGHT.lamps, ...(l.lamps || {}) }; return { v: 1, name: String(q.name || 'わたしの部屋').slice(0, 40), theme: th, room: r, items, light: l };
}
// 共有用の短い文字列。圧縮できる環境では縮める
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
export async function encode(S) { const q = clone(S); q.items.forEach((i) => { delete i.image; }); const u = new TextEncoder().encode(JSON.stringify(q)); return typeof CompressionStream === 'function' ? 'm1' + b64(await pipe(u, new CompressionStream('deflate-raw'))) : 'm0' + b64(u); }
export async function decode(t) { t = t.trim(); if (t[0] === '{') return sane(JSON.parse(t)); const m = t.match(/m([01])([\w-]{20,})/); if (!m) throw new Error('部屋のコードではありません'); let u = un64(m[2]); if (m[1] === '1') u = await pipe(u, new DecompressionStream('deflate-raw')); return sane(JSON.parse(new TextDecoder().decode(u))); }
