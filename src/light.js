// 光の仕様。1日の光を時刻ごとの数値で持ち、間をなめらかにつなぐ。この表がそのまま配布する「光の仕様書」になる。
import * as THREE from 'three';
import { lerp, clamp, rad, smooth } from './geo.js';

// az:太陽の向き(度。0=奥の壁の後ろ、90=左の壁の後ろ) el:高さ(度) sun:強さ k:色温度 / sky:空の明るさと色(上,地平) / fill:天井側からのやわらかい光 / key:写真としての明るさの目標 / lamp:照明の自動点灯 / bg:模型の外の色(上,下)
export const DAY = [
  { h: 0,    name: '深夜', az: 112, el: 36, sun: 0.22, k: 12000, sky: 0.024, zen: '#142a66', hor: '#2a478a', fill: 0.035, fc: '#5270cc', key: 0.09, lamp: 1, bg: ['#1d2230', '#10131b'] },
  { h: 4.4,  name: '夜明け前', az: 116, el: 24, sun: 0.45, k: 11000, sky: 0.2, zen: '#1f3560', hor: '#506a98', fill: 0.03, fc: '#7390c8', key: 0.12, lamp: 0.85, bg: ['#283146', '#1a2030'] },
  { h: 5.4,  name: '夜明け', az: -40, el: 3, sun: 0.0, k: 3000, sky: 0.9, zen: '#4a6cab', hor: '#e0a58d', fill: 0.3, fc: '#aab2dc', key: 0.17, lamp: 0.5, bg: ['#8390b0', '#c2a49d'] },
  { h: 6.6,  name: '朝', az: -34, el: 16, sun: 14, k: 3900, sky: 2.6, zen: '#6d9ed6', hor: '#ffd9b0', fill: 0.7, fc: '#dbe2f2', key: 0.32, lamp: 0, bg: ['#f0eeea', '#f8e9d8'] },
  { h: 9,    name: '午前', az: -22, el: 33, sun: 17, k: 4900, sky: 3.4, zen: '#5c9be0', hor: '#e2eef6', fill: 0.9, fc: '#e9eef5', key: 0.36, lamp: 0, bg: ['#fbf9f5', '#fcf7ee'] },
  { h: 12,   name: '昼', az: 38, el: 50, sun: 6, k: 5400, sky: 4.3, zen: '#4f93df', hor: '#e2f0f8', fill: 1.1, fc: '#eff2f5', key: 0.37, lamp: 0, bg: ['#fbfaf7', '#fcf9f3'] },
  { h: 13.8, name: '昼すぎ', az: 79, el: 40, sun: 7.5, k: 5150, sky: 3.9, zen: '#5595de', hor: '#eaeeea', fill: 1.0, fc: '#f1f1f0', key: 0.365, lamp: 0, bg: ['#fbf8f3', '#fcf6ec'] },
  { h: 15,   name: '午後', az: 104, el: 32, sun: 17, k: 4850, sky: 3.2, zen: '#5b98dc', hor: '#f2e9d6', fill: 0.9, fc: '#f3efea', key: 0.36, lamp: 0, bg: ['#fbf7ef', '#fcf3e5'] },
  { h: 16.9, name: '夕方', az: 116, el: 14, sun: 16, k: 3650, sky: 1.5, zen: '#6f8fc4', hor: '#ffb884', fill: 0.35, fc: '#d9c2d2', key: 0.27, lamp: 0.0, bg: ['#f0d8c6', '#f6cba2'] },
  { h: 17.9, name: '日暮れ', az: 122, el: 5, sun: 5, k: 2300, sky: 0.8, zen: '#4b5fa5', hor: '#ff8a5e', fill: 0.2, fc: '#a894c8', key: 0.18, lamp: 0.6, bg: ['#8f7ea0', '#d08f78'] },
  { h: 18.7, name: '宵', az: 122, el: 2, sun: 0.0, k: 9000, sky: 0.2, zen: '#27459a', hor: '#8068c0', fill: 0.1, fc: '#6a78d6', key: 0.13, lamp: 1, bg: ['#3b435f', '#3f394b'] },
  { h: 20,   name: '夜', az: 112, el: 32, sun: 0.2, k: 12000, sky: 0.028, zen: '#183080', hor: '#3355a8', fill: 0.065, fc: '#5673d4', key: 0.108, lamp: 1, bg: ['#232a3c', '#151923'] },
];
export function kelvin(k) { // 色温度→線形RGB（最大1）
  k = clamp(k, 1000, 15000) / 100; let r, g, b; if (k <= 66) { r = 255; g = 99.47 * Math.log(k) - 161.12; b = k <= 19 ? 0 : 138.52 * Math.log(k - 10) - 305.04; } else { r = 329.7 * Math.pow(k - 60, -0.1332); g = 288.12 * Math.pow(k - 60, -0.0755); b = 255; }
  const c = new THREE.Color().setRGB(clamp(r / 255), clamp(g / 255), clamp(b / 255), THREE.SRGBColorSpace); return c;
}
// 電球の色。写真と同じように白の基準を電球側へ寄せ、部屋じゅうが橙一色になるのを防ぐ
export const lampC = (k) => { const a = kelvin(k), b = kelvin(4300), c = new THREE.Color(a.r / b.r, a.g / b.g, a.b / b.b), m = Math.max(c.r, c.g, c.b); return c.multiplyScalar(1 / m); };
const C = (s) => new THREE.Color(s), mixC = (a, b, t) => C(a).lerp(C(b), t);
export function dayAt(h, weather = 'clear', o = {}) {
  h = ((h % 24) + 24) % 24; let i = 0; while (i < DAY.length - 1 && DAY[i + 1].h <= h) i++; const a = DAY[i], b = DAY[(i + 1) % DAY.length], bh = b.h <= a.h ? b.h + 24 : b.h, t = (h - a.h) / (bh - a.h), q = smooth(0, 1, t) * 0.5 + t * 0.5;
  const N = (k) => lerp(a[k], b[k], q), night = h < 5.4 || h >= 18.7;
  // 朝は奥の窓から左の壁へ、午後は左の窓から奥の壁へ光が当たる。夜は同じ光源を月として使う。sun で手動の向きに変えられる
  const jump = (a.sun === 0 || b.sun === 0) && Math.abs(a.az - b.az) > 90, az = rad(o.az ?? (jump ? (a.sun === 0 ? b.az : a.az) : N('az'))), el = rad(o.el ?? N('el'));
  const s = { h, weather, name: t < 0.5 ? a.name : b.name, night, dir: new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize(), sun: N('sun'), sunC: kelvin(N('k')), k: N('k'), sky: N('sky'), zen: mixC(a.zen, b.zen, q), hor: mixC(a.hor, b.hor, q), fill: N('fill'), fc: mixC(a.fc, b.fc, q), key: N('key'), az: az * 57.29578, el: el * 57.29578, lamp: N('lamp'), bg: [mixC(a.bg[0], b.bg[0], q), mixC(a.bg[1], b.bg[1], q)] };
  if (weather !== 'clear') { const W = { cloud: [0.1, 0.85, 0.55, 0.92], rain: [0.0, 0.5, 0.85, 0.66], snow: [0.04, 1.05, 0.6, 1.0] }[weather] || [1, 1, 0, 1]; const g = C(night ? '#27324a' : weather === 'snow' ? '#e2e8ee' : '#a9b5c0'); s.sun *= W[0]; s.sky *= W[1]; s.zen.lerp(g, W[2]); s.hor.lerp(g, W[2]); if (!night) s.key *= W[3]; s.bg = s.bg.map((c) => c.lerp(C(night ? '#1c2230' : weather === 'rain' ? '#b9c0c6' : '#dcdfe1'), W[2] * 0.6)); if (weather === 'rain' && !night) s.lamp = Math.max(s.lamp, 0.6); }
  s.sunRGB = s.sunC.clone().multiplyScalar(s.sun); s.zenRGB = s.zen.clone().multiplyScalar(s.sky); s.horRGB = s.hor.clone().multiplyScalar(s.sky); s.fillRGB = s.fc.clone().multiplyScalar(s.fill); return s;
}
