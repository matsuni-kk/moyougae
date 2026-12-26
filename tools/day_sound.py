# 紹介動画（12秒・1日の移り変わり）の音を合成する。python3 tools/day_sound.py <出力.wav>
# 朝の鳥 → 昼のピアノとそよ風 → 7.8秒で照明が点く音 → 夜の虫。外部の音源は使わない
import sys, wave
import numpy as np
SR = 48000; T = 12.0; N = int(SR * T); rng = np.random.default_rng(7); L = np.zeros(N + SR * 3); R = L.copy(); WL = L.copy(); WR = L.copy()
def put(x, t, g=1.0, pan=0.0, wet=0.25):
    i = int(t * SR); x = x[: len(L) - i]; a = (pan + 1) * np.pi / 4; l, r = np.cos(a) * g * 1.414, np.sin(a) * g * 1.414
    L[i:i + len(x)] += x * l; R[i:i + len(x)] += x * r; WL[i:i + len(x)] += x * l * wet; WR[i:i + len(x)] += x * r * wet
def band(x, lo, hi, s=0.35):
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-6
    return np.fft.irfft(F / (1 + (lo / f) ** (1 / s)) / (1 + (f / hi) ** (1 / s)), len(x))
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def piano(m, v=0.6, d=3.4):  # フェルトをはさんだようなやわらかいピアノ
    t = np.arange(int(SR * d)) / SR; f0 = hz(m); y = np.zeros_like(t)
    for n in range(1, 13):
        f = f0 * n * np.sqrt(1 + 0.00035 * n * n)
        if f > 7000: break
        a = n ** -1.35 * np.exp(-f / (900 + 1500 * v)) * (0.55 if n == 7 else 1); k = 0.75 + 0.0011 * f
        for det, w in ((-0.35, 0.5), (0.4, 0.5)): y += w * a * np.sin(2 * np.pi * (f + det) * t + rng.uniform(0, 6.28)) * (0.72 * np.exp(-t * k * 1.9) + 0.28 * np.exp(-t * k * 0.55))
    y *= (1 - np.exp(-t / 0.004)) * np.minimum(1, (d - t) / 0.25); th = band(rng.standard_normal(int(SR * 0.09)), 90, 420) * np.exp(-np.arange(int(SR * 0.09)) / SR / 0.018)
    y[: len(th)] += th * 0.35 * v; return y * v
B = 0.65; roll = 0.022
chords = [(0.0, [36, 48, 55, 62, 64]), (2.6, [40, 47, 55, 59, 62]), (5.2, [33, 45, 52, 60, 64]), (7.8, [29, 45, 52, 57, 60]), (10.4, [36, 43, 52, 55, 62])]
for t, ch in chords:
    for i, m in enumerate(ch): put(piano(m, 0.44 if i else 0.56), t + 0.05 + i * roll, 0.34, -0.25 + 0.1 * i, 0.3)
    if t < 10:
        for k, i in enumerate((2, 3, 4)): put(piano(ch[i], 0.3, 2.2), t + 0.05 + B * (1.5 + k * 0.5), 0.26, -0.1 + 0.12 * k, 0.35)
for t, m, v in [(0.05, 79, .42), (0.7, 72, .4), (1.35, 74, .46), (2.0, 76, .5), (2.65, 74, .5), (3.625, 71, .4), (3.95, 74, .44), (4.6, 79, .52), (5.25, 76, .54), (6.225, 72, .42), (6.55, 76, .46), (7.2, 79, .5), (7.85, 81, .6), (9.15, 79, .4), (9.8, 76, .4), (10.45, 74, .44), (11.1, 72, .4)]: put(piano(m, v), t, 0.42, 0.18, 0.42)
def chirp(f, d, sw, vib):  # 鳥の一声
    t = np.arange(int(SR * d)) / SR; u = t / d; ph = 2 * np.pi * np.cumsum(f * (1 + sw * np.sin(np.pi * u) + vib * np.sin(2 * np.pi * 27 * t))) / SR; return (np.sin(ph) + 0.12 * np.sin(2 * ph)) * np.sin(np.pi * u) ** 1.6
for t0, f, p in ((0.55, 3000, -0.6), (1.5, 2650, 0.55), (2.25, 3100, -0.45), (3.3, 2750, 0.65)):
    for k in range(rng.integers(3, 6)): put(chirp(f * rng.uniform(0.92, 1.1), rng.uniform(0.06, 0.12), rng.uniform(-0.16, 0.2), 0.02), t0 + k * rng.uniform(0.11, 0.15), 0.045 * (1 - t0 / 6), p, 0.7)
t = np.arange(N) / SR; day = np.clip(t / 1.2, 0, 1) * np.clip((8.2 - t) / 2.2, 0, 1); sw = 0.7 + 0.3 * np.sin(2 * np.pi * 0.21 * t + 1)
for ch, w in ((L, WL), (R, WR)): ch[:N] += band(rng.standard_normal(N), 140, 520) * day * sw * 0.03
for dt, g in ((0, 1.0), (0.085, 0.62)):  # 照明のひもを引く音
    n = int(SR * 0.05); u = np.arange(n) / SR; put((band(rng.standard_normal(n), 900, 3600) * np.exp(-u / 0.0035) * 0.5 + np.sin(2 * np.pi * 1450 * u) * np.exp(-u / 0.006) * 0.22 + np.sin(2 * np.pi * 420 * u) * np.exp(-u / 0.011) * 0.25), 7.72 + dt, 0.3 * g, 0.55, 0.35)
night = np.clip((t - 8.1) / 1.6, 0, 1)
for f, p, r0, g in ((2950, -0.7, 0.0, 0.016), (3250, 0.7, 0.31, 0.012)):  # 夜の虫。耳に刺さらない高さと小ささ
    tr = np.clip(np.sin(2 * np.pi * (t + r0) / 0.92) * 3, 0, 1); x = np.sin(2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * 31 * t)) * (0.5 + 0.5 * np.sin(2 * np.pi * 31 * t)) ** 2 * tr * night; put(x, 0, g, p, 0.6)
n = int(SR * 1.7); u = np.arange(n) / SR; out = []
for dry, w in ((L, WL), (R, WR)):
    ir = band(rng.standard_normal(n), 180, 3200) * np.exp(-u / 0.36); ir[: int(SR * 0.012)] = 0; ir /= np.sqrt(np.sum(ir ** 2)); M = len(w) + n; out.append((dry + 0.9 * np.fft.irfft(np.fft.rfft(w, M) * np.fft.rfft(ir, M), M)[: len(w)])[:N])
y = np.stack(out, 1); y = np.stack([band(y[:, c], 32, 9500, 0.25) for c in (0, 1)], 1); y *= (np.minimum(1, t / 0.02) * np.clip((T - t) / 0.7, 0, 1) ** 1.2)[:, None]; y *= 0.6 / np.abs(y).max()
with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR); q = (y * 8388607).astype(np.int32); w.writeframes(q.astype('<i4').tobytes() and np.frombuffer(q.astype('<i4').tobytes(), np.uint8).reshape(-1, 4)[:, :3].tobytes())
