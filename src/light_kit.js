// 「光だけの部品」。もようがえと同じ1日の光を、ほかの three.js の作品へ差し込むための入口。tools/build.mjs --light が1つのファイルにまとめる
import { DAY, dayAt, lampC } from './light.js';
import { LOOKS, RECIPES } from './look.js';
const hex = (c) => '#' + c.getHexString(), r = (v) => Math.round(v * 1e4) / 1e4;
export { DAY as keyframes, LOOKS as looks, RECIPES as recipes };
// 時刻(0〜24)と天気(clear/cloud/rain/snow)から、光の数値を返す。three.js が無くても使える
export function lightAt(hour, weather = 'clear', sun = {}) {
  const d = dayAt(hour, weather, sun);
  return { hour: r(d.h), name: d.name, weather, night: d.night, sun: { direction: [r(d.dir.x), r(d.dir.y), r(d.dir.z)], azimuth: r(d.az), elevation: r(d.el), intensity: r(d.sun), kelvin: Math.round(d.k), color: hex(d.sunC) }, sky: { intensity: r(d.sky), zenith: hex(d.zen), horizon: hex(d.hor) }, fill: { intensity: r(d.fill), color: hex(d.fc) }, exposureKey: r(d.key), lamps: r(d.lamp), background: d.bg.map(hex) };
}
// three.js の場面に太陽・空・背景を足す。set(時刻, 天気) で変わり、follow() で実際の時刻に合わせ続ける
export function addRoomLight(THREE, scene, renderer, o = {}) {
  const sun = new THREE.DirectionalLight(0xffffff, 1), sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1), size = o.size || 6, lamps = o.lamps || [], K = o.brightness || 1; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.01; sun.shadow.radius = 4;
  const c = sun.shadow.camera, s = size * 0.75; c.left = c.bottom = -s; c.right = c.top = s; c.near = 0.5; c.far = size * 4; scene.add(sun, sun.target, sky); if (renderer) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; if (renderer.toneMapping === THREE.NoToneMapping) renderer.toneMapping = THREE.AgXToneMapping; }
  const base = lamps.map((l) => l.intensity), at = new THREE.Vector3(...(o.center || [0, 1, 0])), bulb = lampC(o.lampKelvin || 2900); let timer = 0;
  const api = { sun, sky, value: null,
    set(hour, weather = 'clear') { const d = dayAt(hour, weather), up = d.sky * 0.9 + d.fill * 1.6, v = (api.value = lightAt(hour, weather)); sun.position.copy(at).add(new THREE.Vector3(d.dir.x, d.dir.y, d.dir.z).multiplyScalar(size * 2)); sun.target.position.copy(at); sun.color.setRGB(d.sunC.r, d.sunC.g, d.sunC.b); sun.intensity = d.sun * 0.42 * K;
      const A = d.zen, B = d.hor, F = d.fc, m = (k) => (A[k] * 0.3 + B[k] * 0.3) * d.sky + F[k] * d.fill, t = Math.max(m('r'), m('g'), m('b'), 1e-4); sky.color.setRGB(m('r') / t, m('g') / t, m('b') / t); sky.groundColor.copy(sky.color).multiplyScalar(0.55); sky.intensity = up * K;
      lamps.forEach((l, i) => { l.color.setRGB(bulb.r, bulb.g, bulb.b); l.intensity = base[i] * d.lamp; }); if (o.background !== false) { scene.background ||= new THREE.Color(); if (scene.background.isColor) scene.background.setRGB((d.bg[0].r + d.bg[1].r) / 2, (d.bg[0].g + d.bg[1].g) / 2, (d.bg[0].b + d.bg[1].b) / 2); }
      if (renderer) { const e = d.sun * 0.42 * 0.1 + up * 0.32 + d.lamp * Math.min(0.8, base.reduce((q, v) => q + v, 0) * 0.055); renderer.toneMappingExposure = (o.exposure || 1) * Math.min(9, (d.key * 3.1) / e); } return v; },
    follow(weather = 'clear', every = 20000) { const f = () => { const n = new Date(); api.set(n.getHours() + n.getMinutes() / 60 + n.getSeconds() / 3600, weather); }; f(); clearInterval(timer); timer = setInterval(f, every); return () => clearInterval(timer); },
    dispose() { clearInterval(timer); scene.remove(sun, sun.target, sky); sun.dispose(); sky.dispose(); } }; api.set(o.hour ?? 9, o.weather); return api;
}
