// 仕上げ（写真の現像にあたる部分）と、時刻・天気・仕上げを組にした「光のレシピ」
// con:陰影の強さ toe:影の締まり sat:色の濃さ warm:あたたかさ(-1..1) ev:明るさ fade:黒の浮き bloom:ふんわり hal:光のにじみの赤み grain:粒 vig:周辺の落ち sh/hi:影と光に足す色 beam:光のすじ blur:背景ぼけ soft:影のやわらかさ leaf:葉の影
export const BASE = { con: 1.1, toe: 1.44, sat: 1.04, warm: 0, ev: -0.06, fade: 0, bloom: 0.08, hal: 0, grain: 0, vig: 0.05, sh: [0, 0, 0], hi: [0, 0, 0], beam: 0.35, blur: 0, soft: 1, leaf: 0, mono: 0 };
export const LOOKS = {
  clean: { name: 'そのまま', note: '選んだ色に忠実' },
  airy: { name: 'ふんわり', note: '明るくやわらかい', con: 0.92, toe: 1.16, ev: 0.22, sat: 1.0, warm: 0.08, bloom: 0.18, fade: 0.015, beam: 0.55, vig: 0, hi: [0.01, 0.006, 0], soft: 1.8 },
  film: { name: 'フィルム', note: '少し色あせた写真', con: 1.04, toe: 1.24, sat: 0.95, warm: 0.12, fade: 0.05, bloom: 0.13, hal: 0.7, grain: 0.02, vig: 0.2, sh: [-0.012, 0.006, 0.016], hi: [0.022, 0.01, -0.016] },
  mag: { name: '雑誌', note: '影がくっきり', con: 1.2, toe: 1.5, sat: 0.92, warm: -0.06, bloom: 0.05, grain: 0.008, vig: 0.06, soft: 0.45, beam: 0.15 },
  amber: { name: '琥珀', note: '夕日のような色', con: 1.06, toe: 1.34, sat: 1.04, warm: 0.5, bloom: 0.16, hal: 0.5, beam: 0.7, vig: 0.22, hi: [0.02, 0.006, -0.02] },
  cine: { name: '映画', note: '暗めで深い色', con: 1.16, toe: 1.5, sat: 0.98, ev: -0.42, warm: 0.04, bloom: 0.16, hal: 0.4, grain: 0.016, vig: 0.42, sh: [-0.016, 0.002, 0.02], hi: [0.018, 0.006, -0.012], beam: 0.8 },
  mini: { name: 'ミニチュア', note: '手前と奥がぼける', con: 1.1, toe: 1.34, sat: 1.18, ev: 0.12, bloom: 0.08, blur: 0.62, vig: 0.12 },
  dream: { name: '夢見心地', note: '光がにじむ', con: 0.9, toe: 1.12, ev: 0.16, sat: 1.05, warm: 0.14, bloom: 0.42, hal: 0.35, fade: 0.035, beam: 1.1, blur: 0.28, soft: 2.2, vig: 0.1 },
  mono: { name: '白黒', note: '形と影だけ', con: 1.14, toe: 1.24, sat: 0, mono: 1, grain: 0.028, vig: 0.2, bloom: 0.1 },
};
export const lookOf = (key, tweak = {}) => ({ ...BASE, ...(LOOKS[key] || {}), ...tweak });
// 光のレシピ。1回押すだけで時刻・天気・日の入り方・仕上げがまとめて決まる
export const RECIPES = [
  { id: 'asa', name: '朝の光', time: 8.3, weather: 'clear', look: 'airy' },
  { id: 'hiru', name: '昼下がり', time: 14.1, weather: 'clear', look: 'clean' },
  { id: 'komorebi', name: '木もれ日', time: 9.6, weather: 'clear', look: 'film', view: 'trees', sun: { az: -36, el: 37 }, tweak: { leaf: 0.92, ev: 0.2, beam: 1.1, con: 1.1 } },
  { id: 'yuhi', name: '夕日', time: 16.8, weather: 'clear', look: 'amber' },
  { id: 'yoi', name: '宵', time: 18.35, weather: 'clear', look: 'film' },
  { id: 'yoru', name: '夜の灯り', time: 21, weather: 'clear', look: 'clean' },
  { id: 'eiga', name: '夜ふかし', time: 23.6, weather: 'clear', look: 'cine' },
  { id: 'ame', name: '雨の日', time: 15.5, weather: 'rain', look: 'film' },
  { id: 'yuki', name: '雪の朝', time: 9.5, weather: 'snow', look: 'airy', view: 'eda', tweak: { ev: 0.02, bloom: 0.1 } },
  { id: 'hanami', name: '花見', time: 10.4, weather: 'clear', look: 'airy', view: 'sakura', tweak: { leaf: 0.55, ev: 0.12 } },
  { id: 'momiji', name: '紅葉', time: 15.4, weather: 'clear', look: 'film', view: 'momiji' },
  { id: 'mini', name: 'ミニチュア', time: 13.2, weather: 'clear', look: 'mini' },
];
