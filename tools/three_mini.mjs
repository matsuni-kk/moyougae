// 「光だけの部品」が使う分だけの、色と向きの小さな計算。three.js と同じ結果になる
const L = (c) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4)), S = (c) => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055);
export const SRGBColorSpace = 'srgb';
export class Color { constructor(r = 1, g, b) { if (typeof r === 'string') { const n = parseInt(r.slice(1), 16); this.setRGB((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, SRGBColorSpace); } else if (r instanceof Color) this.setRGB(r.r, r.g, r.b); else this.setRGB(r, g ?? r, b ?? r); }
  setRGB(r, g, b, s) { this.r = s ? L(r) : r; this.g = s ? L(g) : g; this.b = s ? L(b) : b; return this; } clone() { return new Color(this); } multiplyScalar(k) { this.r *= k; this.g *= k; this.b *= k; return this; } lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
  getHexString() { return [this.r, this.g, this.b].map((v) => Math.round(Math.min(1, Math.max(0, S(v))) * 255).toString(16).padStart(2, '0')).join(''); } }
export class Vector3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; } }
