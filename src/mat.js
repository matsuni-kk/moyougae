// 質感の一覧と、部屋の光（跳ね返り・すき間の影）を受け取る材質
import * as THREE from 'three';
import { tex, TILES, LAYINFO, LAY_ID, SURF, SURF_PARS, readTile, toSRGB } from './tex.js';
import { PATTERNS, fillColors, patCanvas, patAvg } from './pattern.js';

export const U = {
  uG0: { value: null }, uG1: { value: null }, uG2: { value: null }, uG3: { value: null }, uGMin: { value: new THREE.Vector3() }, uGSize: { value: new THREE.Vector3(1, 1, 1) },
  uAO: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uGIOn: { value: 0 }, uFlatTop: { value: new THREE.Color(1.5, 1.5, 1.5) }, uFlatBot: { value: new THREE.Color(0.75, 0.74, 0.72) },
  uBoxMin: { value: new THREE.Vector3(-2.5, 0, -2.5) }, uBoxMax: { value: new THREE.Vector3(2.5, 2.7, 2.5) }, uEnvPos: { value: new THREE.Vector3(0, 1.2, 0) }, uSpec: { value: 1 },
  uPrev: { value: null }, uDep: { value: null }, uPM: { value: new THREE.Matrix4() }, uPW: { value: new THREE.Matrix4() }, uNF: { value: new THREE.Vector2(1, 50) }, uSSR: { value: 0 }, uSRa: { value: 1 }, uFr: { value: 0 }, uGT: { value: 0 },
};
export const PX = 40, PY = 20, PZ = 40, TX = 5, TY = 4;
export const GI_GLSL = `
uniform sampler2D uG0,uG1,uG2,uG3; uniform vec3 uGMin,uGSize;
vec4 giA(sampler2D t, vec2 a, vec2 b, float f){ return mix(texture2D(t,a),texture2D(t,b),f); }
void giF(vec3 wp, vec3 n, float ofs, out float cv, out vec3 a0, out vec3 sx, out vec3 sy, out vec3 sz){ vec3 N=vec3(${PX}.,${PY}.,${PZ}.); vec3 cell=uGSize/N; vec3 g=(wp+n*cell*ofs-uGMin)/uGSize*N; float y=clamp(g.y-.5,0.,N.y-1.001); float y0=floor(y); vec2 xz=clamp(g.xz,vec2(.5),N.xz-.5); vec2 at=vec2(${TX}.,${TY}.)*N.xz; vec2 a=(vec2(mod(y0,${TX}.),floor(y0/${TX}.))*N.xz+xz)/at; float y1=y0+1.; vec2 b=(vec2(mod(y1,${TX}.),floor(y1/${TX}.))*N.xz+xz)/at; float f=y-y0;
  vec4 s0=giA(uG0,a,b,f); cv=s0.a; float w=1./max(s0.a,.02); a0=max(s0.rgb*w,0.)+1e-5; sx=giA(uG1,a,b,f).rgb*w; sy=giA(uG2,a,b,f).rgb*w; sz=giA(uG3,a,b,f).rgb*w; }
vec3 giV(vec3 a0, vec3 sx, vec3 sy, vec3 sz, vec3 n){ vec3 dn=(sx*n.x+sy*n.y+sz*n.z)*.5; vec3 len=sqrt(sx*sx+sy*sy+sz*sz)*.5+1e-6; vec3 k=min(len/a0,.985); vec3 q=clamp(.5+.5*dn/len,0.,1.); vec3 p=1.+2.*k; vec3 aa=(1.-k)/(1.+k); return a0*(aa+(1.-aa)*(p+1.)*pow(q,p)); }
vec3 giK(vec3 wp, vec3 n, float ofs, out float cv){ vec3 a,x,y,z; giF(wp,n,ofs,cv,a,x,y,z); return giV(a,x,y,z,n); }
vec3 giE(vec3 wp, vec3 n){ float c; vec3 e=giK(wp,n,.8,c); if(c<.3){ float d=0.; vec3 f=e,m=normalize(n+vec3(0.,.35,0.)),q=wp; for(int i=0;i<2;i++){ f=giK(q,m,2.4,d); if(d>.05) break; q=wp*vec3(.86,1.,.86)+vec3(0.,.4,0.); } e=mix(d>.05?f*.75:e,e,smoothstep(.02,.3,c)); } return e; }
`;
// tint:質感のタイル r:粗さ m:金属 n:凹凸の強さ cc:透明な塗り膜 fz:[ふちの明るさ,正面の沈み,広がり](布の毛羽) ch:[種類,強さ](見る向きで変わる照り。1=木 2=毛並み)
// mv:[色むら,つやむら,細かさ] wr:[縁の明るさ,つや,効き始めの曲がり] fur:{len,n,ln:倒れ,fr:倒れの細かさ}
// 割り付け lay の A=寸法 B=[1枚ごとの明暗,色み,つや,傾き] C=[目地の幅,面取りの幅,面取りの強さ,縁の陰り](m) gr=目地の色(無ければ地の色を暗く、数なら地の色の倍率)
const WOODB = [0.1, 0.55, 0.05, 0.012];
export const MATS = {
  wood: { label: '木', tint: 'wood', r: 0.41, n: 0.8, ch: [1, 0.55], mv: [0.05, 0.04, 2.2], wr: [0.2, -0.08, 45], lay: 'plank', A: [0.17, 40, 0, 0.35], B: [0.1, 0.7, 0.06, 0.006], C: [0, 0.002, 0, 0.1], bake: null },
  lacquer: { label: '塗りつや', tint: 'gloss', r: 0.3, n: 0.12, cc: 0.85, mv: [0.015, 0.02, 1.5], wr: [0.1, 0, 60] }, paint: { label: '塗装', tint: 'paint', r: 0.52, n: 0.32, mv: [0.018, 0.05, 1.6], wr: [0.09, -0.08, 60] }, plastic: { label: '樹脂', tint: 'gloss', r: 0.34, n: 0.14, mv: [0.01, 0.03, 2], wr: [0.06, -0.05, 60] },
  linen: { label: '麻', tint: 'linen', r: 0.93, n: 0.9, va: 1, mv: [0.027, 0, 6], fz: [0.4, 0.06, 2.6], wr: [0.05, 0, 40] }, boucle: { label: 'ブークレ', tint: 'boucle', r: 1, n: 0.8, va: 1, mv: [0.03, 0, 7], fz: [0.5, 0.1, 2.2], fur: { len: 0.0052, n: 7, ln: 0.5, fr: 60, root: 0.8 } }, velvet: { label: 'ベルベット', tint: 'velvet', r: 0.72, n: 0.9, va: 1, mv: [0.01, 0.03, 3], fz: [1.3, 0.4, 2.6], ch: [2, 0.55] }, leather: { label: '革', tint: 'leather', r: 0.43, n: 0.95, va: 1, mv: [0.06, 0.09, 3.2], wr: [0.3, -0.08, 48] }, knit: { label: '編み', tint: 'knit', r: 1, n: 0.8, va: 1, mv: [0.018, 0, 5], fz: [0.45, 0.08, 2.4] },
  sherpa: { label: 'もこもこ', tint: 'sherpa', r: 1, n: 0.75, va: 1, mv: [0.03, 0, 6], fz: [0.6, 0.1, 2], fur: { len: 0.0085, n: 8, ln: 0.35, fr: 30, root: 0.72 } }, corduroy: { label: 'コーデュロイ', tint: 'corduroy', r: 0.92, n: 0.85, va: 1, mv: [0.03, 0, 5], fz: [0.9, 0.18, 2], ch: [2, 0.25] }, tweed: { label: 'ツイード', tint: 'tweed', r: 0.97, n: 0.9, va: 1, mv: [0.024, 0, 6], fz: [0.35, 0.05, 2.6] },
  pile: { label: '毛足', tint: 'pile', r: 1, n: 0.6, va: 1, mv: [0.036, 0, 5], fz: [0.55, 0.1, 2.2], fur: { len: 0.012, n: 9, ln: 0.8, fr: 26, root: 0.68 } }, shag: { label: '長い毛足', tint: 'shag', r: 1, n: 0.55, va: 1, mv: [0.048, 0, 4], fz: [0.5, 0.1, 2.2], fur: { len: 0.026, n: 10, ln: 0.75, fr: 9, root: 0.56 } }, carpet: { label: '低いカーペット', tint: 'carpet', r: 1, n: 0.7, va: 1, mv: [0.03, 0, 3], fz: [0.4, 0.05, 2.4] },
  rattan: { label: '籐', tint: 'rattan', r: 0.52, n: 0.8, va: 1, mv: [0.06, 0.03, 5] }, cane: { label: '籐の透かし', tint: 'cane', r: 0.5, n: 0.8, va: 1, mv: [0.05, 0, 5] },
  ceramic: { label: '陶器', tint: 'ceramic', r: 0.5, n: 0.5, va: 1, mv: [0.05, 0.08, 7], wr: [0.12, -0.05, 40] }, glaze: { label: '釉薬', tint: 'glaze', r: 0.32, n: 0.4, cc: 0.9, va: 1, mv: [0.05, 0.03, 8], wr: [0.42, 0.05, 45] }, plaster: { label: '漆喰', tint: 'plaster', r: 0.92, n: 0.3, va: 1, mv: [0.02, 0.02, 0.9] }, concrete: { label: 'コンクリート', tint: 'concrete', r: 0.74, n: 0.55, va: 1, mv: [0.05, 0.05, 0.8], wr: [0.12, 0, 40] },
  marble: { label: '大理石', tint: 'marble', r: 0.15, n: 0.4, deep: 1, mv: [0.015, 0.015, 1.2], wr: [0.05, 0, 60] }, terrazzo: { label: 'テラゾー', tint: 'terrazzo', r: 0.26, n: 0.4, va: 1, mv: [0.02, 0.03, 1.5], wr: [0.05, 0, 60] },
  metal: { label: '金属みがき', tint: 'gloss', r: 0.15, m: 1, n: 0.1, va: 1, mv: [0.02, 0.03, 4], wr: [0.05, 0.02, 60] }, brushed: { label: '金属つや消し', tint: 'brushed', r: 0.33, m: 1, n: 0.45, ani: 0.68, va: 1, mv: [0.03, 0.03, 3], wr: [0.12, -0.08, 60] },
  paper: { label: '紙', tint: 'paper', r: 0.95, n: 0.8, va: 1, mv: [0.02, 0, 3] }, leaf: { label: '葉', tint: 'leaf', r: 0.42, n: 0.4, double: 1 }, bark: { label: '幹', tint: 'bark', r: 0.9, n: 0.8, va: 1, mv: [0.08, 0, 9] }, soil: { label: '土', tint: 'soil', r: 1, n: 0.9, va: 1, mv: [0.1, 0, 12] }, washi: { label: '和紙', tint: 'washi', r: 0.93, n: 0.9, va: 1, mv: [0.015, 0, 1.2] }, cork: { label: 'コルク', tint: 'corkT', r: 0.86, n: 0.8, lay: 'grid', A: [0.6, 0.6, 0, 0], B: [0.05, 0.3, 0.03, 0.004], C: [0.0008, 0.0015, 0.2, 0.15], bake: [1.2, 1.2, 2, 2] },
  glass: { label: 'ガラス', glass: 1, r: 0.04, op: 0.055 }, frost: { label: 'すりガラス', glass: 1, frost: 1, r: 0.46, op: 0.36 }, mirror: { label: '鏡', r: 0.02, m: 1 },
  shade: { label: '光る笠', shade: 1, auto: 1, tint: 'linen', r: 0.82, n: 0.5 }, shadeC: { label: '布の笠', shade: 1, tint: 'linen', r: 0.9, n: 0.8 }, shadeP: { label: '和紙の笠', shade: 1, tint: 'washi', bk: 4.5, r: 0.92, n: 0.7 }, shadeG: { label: '乳白ガラスの笠', shade: 1, r: 0.16 }, print: { label: '絵', r: 0.8 }, printgloss: { label: '絵つや', r: 0.25 },
  // 床
  plank: { label: 'フローリング', tint: 'wood', r: 0.42, n: 0.8, ch: [1, 0.6], mv: [0.03, 0.04, 1.2], lay: 'plank', A: [0.15, 1.5, 0.5, 0], B: [0.17, 0.95, 0.1, 0.014], C: [0.0019, 0.0036, 0.45, 0.42], bake: [3, 1.2, 2, 8] },
  plankN: { label: '細い板', tint: 'wood', r: 0.42, n: 0.8, ch: [1, 0.6], mv: [0.03, 0.04, 1.2], lay: 'plank', A: [0.075, 0.9, 0.5, 0], B: [0.19, 0.95, 0.09, 0.012], C: [0.0015, 0.003, 0.4, 0.4], bake: [1.8, 0.9, 2, 12] },
  plankW: { label: '幅広の板', tint: 'wood', r: 0.45, n: 0.95, ch: [1, 0.65], mv: [0.04, 0.05, 1], lay: 'plank', A: [0.24, 2.4, 0.4, 0], B: [0.17, 0.95, 0.1, 0.014], C: [0.0026, 0.0055, 0.5, 0.42], bake: [4.8, 1.92, 2, 8] },
  plankR: { label: '乱尺の板', tint: 'wood', r: 0.42, n: 0.8, ch: [1, 0.6], mv: [0.03, 0.04, 1.2], lay: 'plank', A: [0.11, 0.7, 0.95, 0.45], B: [0.23, 1.1, 0.1, 0.014], C: [0.0017, 0.0033, 0.42, 0.42], bake: [2.8, 1.1, 4, 10] },
  plankO: { label: '古材の板', tint: 'wood', r: 0.62, n: 1.5, ch: [1, 0.35], mv: [0.12, 0.1, 2], lay: 'plank', nail: 1, A: [0.17, 1.7, 0.7, 0.45], B: [0.22, 1, 0.1, 0.05], C: [0.004, 0.008, 0.6, 0.5], bake: [3.4, 1.36, 2, 8] },
  herring: { label: 'ヘリンボーン', tint: 'wood', r: 0.4, n: 0.8, ch: [1, 0.7], mv: [0.03, 0.04, 1.2], lay: 'herring', A: [0.1, 5, 0, 0], B: [0.155, 1, 0.1, 0.016], C: [0.0017, 0.0034, 0.45, 0.42], bake: [1, 1, 10, 10] },
  chevron: { label: 'V字張り', tint: 'wood', r: 0.4, n: 0.8, ch: [1, 0.7], mv: [0.03, 0.04, 1.2], lay: 'chevron', A: [0.5, 0.1, 0.7854, 0], B: [0.15, 1, 0.1, 0.014], C: [0.0016, 0.0032, 0.45, 0.42], bake: [1, 1.41421356, 2, 10] },
  parquet: { label: '寄木の市松', tint: 'wood', r: 0.38, n: 0.8, ch: [1, 0.8], mv: [0.03, 0.04, 1.2], lay: 'parquet', A: [0.3, 5, 0, 0], B: [0.15, 0.95, 0.1, 0.014], C: [0.0014, 0.0028, 0.4, 0.4], bake: [1.2, 1.2, 4, 4] },
  tile: { label: '四角いタイル', tint: 'glaze', r: 0.3, n: 0.35, cc: 0.35, mv: [0.02, 0.03, 1.5], lay: 'grid', A: [0.15, 0.15, 0, 0.008], B: [0.045, 0.3, 0.05, 0.022], C: [0.004, 0.004, 0.8, 0.2], gr: 'auto', bake: [1.2, 1.2, 8, 8] },
  subway: { label: '細長いタイル', tint: 'glaze', r: 0.26, n: 0.4, cc: 0.5, mv: [0.02, 0.03, 1.5], lay: 'grid', A: [0.2, 0.0667, 0.5, 0.004], B: [0.05, 0.3, 0.05, 0.034], C: [0.0036, 0.006, 0.85, 0.2], gr: 'auto', bake: [1.2, 1.0672, 6, 16] },
  hexa: { label: '六角タイル', tint: 'ceramic', r: 0.4, n: 0.4, mv: [0.02, 0.03, 1.5], lay: 'hex', A: [0.14, 0, 0, 0], B: [0.06, 0.4, 0.06, 0.016], C: [0.004, 0.0035, 0.7, 0.2], gr: 'auto', bake: [0.9699, 0.98, 8, 14] },
  scale: { label: 'うろこタイル', tint: 'glaze', r: 0.26, n: 0.4, cc: 0.5, mv: [0.02, 0.03, 1.5], lay: 'scale', A: [0.075, 0, 0, 0], B: [0.08, 0.45, 0.05, 0.034], C: [0.0036, 0.007, 0.8, 0.2], gr: 'auto', bake: [1.2, 1.2, 8, 16] },
  mosaic: { label: '小さなタイル', tint: 'ceramic', r: 0.34, n: 0.35, mv: [0.02, 0.03, 1.5], lay: 'grid', A: [0.026, 0.026, 0, 0.003], B: [0.09, 0.5, 0.08, 0.04], C: [0.0028, 0.003, 0.8, 0.2], gr: 'auto', bake: [0.624, 0.624, 24, 24] },
  check: { label: '市松', tint: 'marble', r: 0.2, n: 0.4, deep: 1, mv: [0.02, 0.03, 1.2], lay: 'grid', chk: [0.055, 0.06, 0.07], A: [0.5, 0.5, 0, 0], B: [0.05, 0.25, 0.04, 0.008], C: [0.0018, 0.003, 0.4, 0.2], bake: [2, 2, 4, 4] },
  concreteF: { label: 'コンクリート打ち放し', tint: 'concrete', r: 0.7, n: 0.5, mv: [0.05, 0.05, 0.8], lay: 'form', A: [1.8, 0.9, 3, 2], B: [0.06, 0.25, 0.05, 0.006], C: [0.005, 0.008, 0.35, 0.15], bake: [3.6, 1.8, 2, 2] }, mortar: { label: 'モルタル', tint: 'mortar', r: 0.86, n: 0.6, va: 1, mv: [0.05, 0.04, 0.9] },
  slab: { label: '大理石の板', tint: 'marble', r: 0.14, n: 0.4, deep: 1, mv: [0.015, 0.015, 1.2], lay: 'grid', A: [0.625, 0.625, 0, 0], B: [0.05, 0.2, 0.03, 0.005], C: [0.002, 0.002, 0.35, 0.15], bake: [1.25, 1.25, 2, 2] },
  cobble: { label: '石畳', tint: 'stone', r: 0.84, n: 0.7, mv: [0.05, 0.05, 1.5], lay: 'stone', A: [0.34, 0.8, 0, 0], B: [0.2, 0.7, 0.08, 0.07], C: [0.014, 0.016, 0.8, 0.35], gr: 0.42, bake: [2.04, 2.04, 6, 6] },
  tatami: { label: '畳', tint: 'tatamiT', r: 0.8, n: 0.8, mv: [0.03, 0.02, 1.2], ch: [1, 0.2], lay: 'tatami', A: [0.83333, 0, 0, 0], B: [0.06, 0.4, 0.03, 0.006], C: [0.003, 0.006, 0.4, 0.3], gr: '#2f3a34', bake: [2.5, 2.5, 1, 1] }, tatamiS: { label: '縁なしの畳', tint: 'tatamiT', r: 0.8, n: 0.8, mv: [0.03, 0.02, 1.2], ch: [1, 0.7], lay: 'tatami', A: [0.83333, 1, 0, 0], B: [0.05, 0.4, 0.03, 0.006], C: [0.004, 0.009, 0.5, 0.35], gr: '#2f3a34', bake: [1.66667, 1.66667, 2, 2] },
  // 壁
  trowel: { label: '漆喰のこて跡', tint: 'trowel', r: 0.84, n: 0.3, va: 1, mv: [0.02, 0.03, 0.9] }, sand: { label: '砂壁', tint: 'sand', r: 1, n: 0.8, va: 1, mv: [0.03, 0, 0.9] },
  brick: { label: 'レンガ', tint: 'brickface', r: 0.9, n: 0.7, mv: [0.05, 0.03, 2], lay: 'grid', A: [0.225, 0.075, 0.5, 0.006], B: [0.3, 1, 0.05, 0.05], C: [0.011, 0.007, 1, 0.35], gr: '#b7afa1', bake: [1.35, 1.2, 6, 16] }, brickW: { label: '白く塗ったレンガ', tint: 'brickface', r: 0.62, n: 0.55, mv: [0.03, 0.05, 1.5], lay: 'grid', flat: 0.72, A: [0.225, 0.075, 0.5, 0.008], B: [0.05, 0.2, 0.06, 0.06], C: [0.01, 0.012, 0.7, 0.2], gr: -0.9, bake: [1.35, 1.2, 6, 16] },
  boards: { label: '板張り', tint: 'wood', r: 0.5, n: 0.9, ch: [1, 0.5], mv: [0.04, 0.05, 1.2], lay: 'plank', A: [0.13, 2.2, 0.6, 0], B: [0.16, 0.9, 0.09, 0.02], C: [0.003, 0.006, 0.7, 0.45], bake: [4.4, 1.04, 2, 8] }, panel: { label: '羽目板', tint: 'wood', r: 0.46, n: 0.8, ch: [1, 0.5], mv: [0.03, 0.04, 1.2], turn: 1, lay: 'plank', A: [0.09, 40, 0, 0], B: [0.12, 0.8, 0.08, 0.01], C: [0.0025, 0.009, 0.75, 0.45], bake: [0.72, 1.2, 1, 8] },
  clothwall: { label: '布張りの壁紙', tint: 'linen', r: 0.92, n: 0.8, va: 1, mv: [0.02, 0, 1], fz: [0.2, 0.02, 3], turn: 1, lay: 'plank', A: [0.92, 40, 0, 0], B: [0.018, 0.1, 0, 0], C: [0.0006, 0.002, 0.15, 0.06], bake: [1.84, 1, 1, 2] }, washiW: { label: '和紙の壁紙', tint: 'washi', r: 0.93, n: 0.9, mv: [0.015, 0, 1.2], lay: 'grid', A: [0.6, 0.45, 0.5, 0], B: [0.008, 0.04, 0, 0], C: [0.0008, 0.004, 0.12, 0.05], bake: [1.2, 0.9, 2, 2] },
};
export const CHOICES = { // 着せ替えで選べる質感の組
  fabric: ['boucle', 'linen', 'velvet', 'leather', 'knit', 'sherpa', 'corduroy', 'tweed'], wood: ['wood', 'lacquer', 'paint', 'marble', 'terrazzo'], metal: ['metal', 'brushed', 'paint', 'wood'], stone: ['marble', 'terrazzo', 'concrete', 'wood', 'lacquer'], pot: ['ceramic', 'glaze', 'concrete', 'terrazzo', 'rattan', 'brushed'], hard: ['paint', 'lacquer', 'wood', 'metal', 'brushed'],
  wall: ['plaster', 'trowel', 'sand', 'paint', 'concrete', 'concreteF', 'mortar', 'brick', 'brickW', 'subway', 'tile', 'mosaic', 'scale', 'boards', 'panel', 'clothwall', 'washiW', 'wood'],
  floor: ['plank', 'plankN', 'plankW', 'plankR', 'plankO', 'herring', 'chevron', 'parquet', 'tile', 'subway', 'hexa', 'scale', 'mosaic', 'check', 'concrete', 'mortar', 'terrazzo', 'slab', 'cobble', 'tatami', 'tatamiS', 'cork', 'shag', 'carpet'],
  weave: ['rattan', 'cane', 'wood', 'linen'], leaf: ['leaf'], shade: ['shade', 'shadeC', 'shadeP', 'shadeG'], glass: ['glass', 'frost', 'lacquer', 'paint', 'wood', 'marble'], mirror: ['mirror'], screen: ['paper'], tatami: ['tatami', 'tatamiS'], rug: ['pile', 'shag', 'sherpa', 'knit', 'linen'], paper: ['paper', 'linen', 'leather'],
};
const V4 = (a, d = [0, 0, 0, 0]) => new THREE.Vector4(...(a ? [...a, 0, 0, 0, 0].slice(0, 4) : d));
function surfU(d) { // 材質1つ分の設定値
  const T = TILES[d.tint], g = d.gr, c = g == null ? new THREE.Vector3(-0.16, 0, 0) : g === 'auto' ? new THREE.Vector3(-9, 0, 0) : typeof g === 'number' ? new THREE.Vector3(-Math.abs(g), 0, 0) : ((k) => new THREE.Vector3(k.r, k.g, k.b))(new THREE.Color(g)); return { uT: { value: new THREE.Vector2(1 / T.t[0], 1 / T.t[1]) }, uSnap: { value: new THREE.Vector2(T.snap || 1, T.snapY || T.snap || 1) }, uLP: { value: new THREE.Vector2(4093, 4093) }, uPatT: { value: new THREE.Vector2(1, 1) }, uGrC: { value: c }, uCk: { value: new THREE.Vector3(...(d.chk || [1, 1, 1])) }, uLA: { value: V4(d.A) }, uLB: { value: V4(d.B) }, uLC: { value: V4(d.C) }, uMv: { value: V4(d.mv, [0, 0, 1, 0]) }, uWear: { value: V4(d.wr) }, uVs: { value: 0.62 / Math.max(T.t[0], T.t[1]) }, uFz: { value: new THREE.Vector3(...(d.fz || [0, 0, 1])) }, uCh: { value: d.ch ? d.ch[1] : 0 }, uPat: { value: null }, uFur: { value: V4(d.fur && [d.fur.len, d.fur.fr, d.fur.ln, d.fur.root]) }, uFurN: { value: d.fur ? d.fur.n : 1 } };
}
function surfD(d) { const D = {}; if (d.lay) D.LAY = LAY_ID[d.lay]; if (d.va) { D.VAR = ''; if (TILES[d.tint].snap) D.SNAP = ''; } if (d.nail) D.NAIL = ''; if (d.chk) D.CHK = ''; if (d.deep) D.DEEP = ''; if (d.turn) D.TURN = ''; if (d.flat) D.FLATC = d.flat.toFixed(2); if (d.wr) D.WEAR = ''; if (d.fz) D.FUZZ = ''; if (d.ch) D.CHAT = d.ch[0]; return D; }
for (const [k, d] of Object.entries(MATS)) if (d.lay && d.bake) LAYINFO[k] = { tint: d.tint, n: d.n, bake: [d.bake[0], d.bake[1]], per: [d.bake[2], d.bake[3]], uniforms: () => surfU(d), defines: (() => { const D = surfD(d); delete D.DEEP; delete D.VAR; delete D.SNAP; return D; })() };

// 部屋の手前2面と天井は描かないので、写り込みでは真っ黒になる。壁があるものとして部屋の明るさで埋める
// 縮小画（thumb.js）は平らな光を1.75にして専用の写り込みを使うので、そちらは触らない
const OPEN_GLSL = `bool inRoom(){ return uGIOn>.5||uFlatTop.r<1.6; }
vec3 openW(vec3 c, vec3 r, vec3 pm, float pt, float ro){ float a=r.x>0.?pm.x:1e3,b=r.z>0.?pm.z:1e3,u=r.y>0.?pm.y:1e3,cl=min(min(r.x<0.?pm.x:1e3,r.z<0.?pm.z:1e3),r.y<0.?pm.y:1e3),op=min(min(a,b),u),s=.03+ro*.6,w=smoothstep(-s,s,(cl-op)/max(pt,.3)); if(w<.004) return c; vec3 n=op==a?vec3(-1.,0.,0.):op==b?vec3(0.,0.,-1.):vec3(0.,-1.,0.); vec3 L=(uGIOn>.5?giE(clamp(vWP+r*pt,uBoxMin+.12,uBoxMax-.12),n):mix(uFlatBot,uFlatTop,.5+.25*(vWP+r*pt).y))*.3183*vec3(.68,.66,.63); float l=dot(L,vec3(.3333))+1e-4; return mix(c,L,w*(1.-smoothstep(.02*l,.35*l,dot(c,vec3(.3333))))); }`;
// 画素ごとに集めた光（面の向きで集めてある）に、質感の凹凸ぶんの明暗を掛ける
const GIR_GLSL = `uniform float uGT; vec3 giR(vec3 wp, vec3 g, vec3 n){ float c; vec3 a,x,y,z; giF(wp,g,.8,c,a,x,y,z); vec3 k=vec3(.3333); return vec3(clamp(dot(giV(a,x,y,z,n),k)/max(dot(giV(a,x,y,z,g),k),1e-5),.35,2.4)); }`;
const SSR_GLSL = `uniform sampler2D uPrev,uDep; uniform mat4 uPM,uPW; uniform vec2 uNF; uniform float uSSR,uFr,uSRa;
float sIgn(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec4 ssr(vec3 P, vec3 N, vec3 V, float ro){ float a0=max(ro*ro,.001),a=a0*.55*uSRa; vec2 xi=fract(vec2(sIgn(gl_FragCoord.xy),sIgn(gl_FragCoord.yx+47.))+uFr*vec2(.7548777,.5698403)); xi.y=min(xi.y,.93); float c=sqrt((1.-xi.y)/(1.+(a*a-1.)*xi.y)),s=sqrt(max(0.,1.-c*c)),ph=6.2831853*xi.x; vec3 up=abs(N.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.); vec3 T=normalize(cross(up,N)),B=cross(N,T); vec3 H=normalize(T*cos(ph)*s+B*sin(ph)*s+N*c); vec3 R=reflect(-V,H); if(dot(R,N)<.01) return vec4(0.); 
  float t=.012*(1.+fract(xi.x*7.)),pt=0.; float zn=uNF.x,zf=uNF.y; for(int i=0;i<26;i++){ vec3 q=P+N*.004+R*t; vec4 h=uPM*vec4(q,1.); vec2 uv=h.xy/h.w*.5+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return vec4(0.); float d=texture2D(uDep,uv).r; float z=zn*zf/(zf-d*(zf-zn)); float dz=-q.z-z; float st=t-pt; if(dz>0.&&d<1.){ if(dz<st*1.3+.03){ float lo=pt,hi=t; for(int j=0;j<4;j++){ float m=(lo+hi)*.5; vec3 e=P+N*.004+R*m; vec4 k=uPM*vec4(e,1.); vec2 w=k.xy/k.w*.5+.5; float dd=texture2D(uDep,w).r; if(-e.z>zn*zf/(zf-dd*(zf-zn))) hi=m; else lo=m; uv=w; } vec4 pw=uPW*vec4(P+N*.004+R*hi,1.); vec4 cc=textureLod(uPrev,pw.xy/pw.w*.5+.5,log2(clamp(hi*a0*.45*uPM[1][1]*.5*float(textureSize(uPrev,0).y)/max(z,.1),1.,9.))); vec2 eg=min(uv,1.-uv); return vec4(min(cc.rgb,vec3(16.)),cc.a*smoothstep(0.,.03,min(eg.x,eg.y))); } } pt=t; t*=1.27; t+=.006; if(t>3.4) break; }
  return vec4(0.); }
`;
const FRAG_SURF = `
vec2 P0=vUvR,dX=dFdx(vUvR),dY=dFdy(vUvR),dV=vec2(0.);
#ifdef DEEP
 { mat3 t0=getTangentFrame(-vViewPosition,normalize(vNormal),vUvR); vec3 v0=normalize(vViewPosition); dV=vec2(dot(v0,t0[0]),dot(v0,t0[1])); }
#endif
#ifdef PAT
 vec2 pq=vUvR;
#endif
#ifdef FUR
 { vec2 ln=(vec2(m_vn(P0*uFur.y),m_vn(P0*uFur.y+19.))-.5)*2.*uFur.z; ln+=(vec2(m_vn(P0*uFur.y*.21+3.),m_vn(P0*uFur.y*.21+41.))-.5)*uFur.z; ln*=vFT*vFT*uFur.x*1.6; P0-=ln;
 // 柄は毛の倒れにほとんど付いていかせない（境目が波打つ）。毛先だけ数ミリ混ざる
#ifdef PAT
  pq-=ln*.16+(m_h2(floor(mat2(.8,.6,-.6,.8)*vUvR*310.))-.5)*uFur.x*.42*vFT;
#endif
 }
#endif
#ifdef PAT
 // 1枚の柄の端で、反対側の端の色を拾わない
 { vec2 pc=floor(vUvR*uPatT),pm_=clamp(max(abs(dX),abs(dY))*uPatT*.6,.0006,.2); diffuseColor.rgb=textureGrad(uPat,clamp(pq*uPatT,pc+pm_,pc+1.-pm_),dX*uPatT,dY*uPatT).rgb; }
#endif
${SURF}
#ifdef SHD
 { shW=1.;
 #if SHD==1
  vec3 wn=normalize(vNormal); float yv=dot(wn,(viewMatrix*vec4(0.,1.,0.,0.)).xyz),px=max(length(vec2(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)))),1e-6); shW=(1.-smoothstep(.8,2.4,length(vec2(dFdx(yv),dFdy(yv)))/px))*smoothstep(.6,2.,length(fwidth(wn))/px);
 #endif
  diffuseColor.rgb*=mix(vec3(1.)/max(sC,vec3(.05)),vec3(1.),shW); sN.xy*=shW; }
#endif
#ifdef WEAR
 { vec3 wn=normalize(vNormal),nx=dFdx(wn),ny=dFdy(wn),qx=-dFdx(vViewPosition),qy=-dFdy(vViewPosition); float k=max(dot(nx,qx)/max(dot(qx,qx),1e-9),dot(ny,qy)/max(dot(qy,qy),1e-9)); float wv=smoothstep(uWear.z,uWear.z*3.5,k)*(1.-smoothstep(.0035,.010,fp))*(.45+.55*smoothstep(.25,.65,m_vn(P0*60.)*.6+m_vn(P0*17.)*.4)); diffuseColor.rgb*=1.+uWear.x*wv; sR+=uWear.y*wv; }
#endif
#ifdef FUR
 { float far=clamp(fp/.003,0.,1.),fw=mix(.05,.34,far),cov=smoothstep(vFT-fw,vFT+fw,sH*1.08+.06); if(cov<=.02+.96*fract(sIgn(gl_FragCoord.xy+vFT*37.)+uFr*.6180339)) discard; diffuseColor.rgb*=mix(uFur.w,1.14,vFT); sN.xy*=mix(1.,.45,vFT); }
#endif
`;
const FRAG_NORM = `
vec2 n2=sN.xy*normalScale,pn_=vec2(-sD.y,sD.x); vec3 mapN=normalize(vec3(sD*n2.x+pn_*n2.y+sG,max(sN.z,.2))); normal=normalize(tbn*mapN);
#ifdef CHAT
 { vec3 cV=normalize(vViewPosition);
#if CHAT==1
  vec2 cq=P0;
#ifdef LAY
  cq=l_q+l_r.xy*9.;
#else
  vec2 l_d=vec2(1.,0.);
#endif
  float fg=m_vn(cq*vec2(7.,2.6))*.65+m_vn(cq*vec2(26.,5.)+7.)*.35-.5; float cv=dot(cV,normalize(tbn[0]*l_d.x+tbn[1]*l_d.y+1e-5)); 
#ifdef LAY
  cv+=(l_k.x-.5)*.12;
  diffuseColor.rgb*=1.+uCh*cv*(.10+.12*(l_k.y-.35));
#endif
  
#if defined(LAY)&&LAY==9
  fg=.18*sign(l_d.x-.5);
#endif
  diffuseColor.rgb*=1.+uCh*fg*cv; sR-=uCh*.10*fg*cv;
#else
  // 毛の倒れ：一定の向きに寝かせ、撫でた跡は毛の向きに沿った細い筋だけにする
  vec2 lq=vec2(P0.x+.05*m_vn(P0*2.6+5.),P0.y); float l1=m_vn(lq*vec2(46.,3.4)),l2=m_vn(lq*vec2(150.,9.)+7.); vec2 ln=vec2((l1-.5)*.36,.38+(l1-.5)*.24+(l2-.5)*.26); diffuseColor.rgb*=max(.35,1.+uCh*dot(vec2(dot(cV,tbn[0]),dot(cV,tbn[1])),ln));
#endif
 }
#endif
`;
function inject(m, def) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, m.userData.u); const T = !!def.tint, fur = !!m.userData.fur;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec2 vUvR;${fur ? ' varying float vFT; uniform float uFurN,uFr; uniform vec4 uFur;' : ''}`).replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vUvR=uv;');
    // 毛足：同じ面を少しずつ外へ押し出して重ねる。先ほど重さで下がる
    if (fur) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'float fT=(float(gl_InstanceID)+1.-fract(uFr*.6180339))/uFurN; vFT=fT; vec3 transformed=position+normalize(normal)*uFur.x*fT; transformed.y-=uFur.x*fT*fT*.38*(1.-max(normal.y,0.));');
    let f = s.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec2 vUvR; uniform sampler2D uAO; uniform vec2 uRes; uniform float uGIOn,uSpec; uniform vec3 uFlatTop,uFlatBot,uBoxMin,uBoxMax,uEnvPos;\n#ifdef PAT\nuniform sampler2D uPat;\n#endif\n${def.shade && T ? 'float shW=1.;\n' : ''}${T ? SURF_PARS + '\nuniform vec3 uFz; uniform float uCh; uniform vec4 uFur; varying float vFT;'.replace(fur ? '' : ' varying float vFT;', '') : 'uniform vec2 uPatT;'}\n${GI_GLSL}\n${GIR_GLSL}\n${OPEN_GLSL}\n${SSR_GLSL}`);
    if (T) f = f.replace('#include <map_fragment>', FRAG_SURF).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness+sR,.04,1.); { float a2=roughnessFactor*roughnessFactor; roughnessFactor=sqrt(sqrt(min(1.,a2*a2+min(.4,2.*sV*normalScale.x*normalScale.x)))); }').replace('#include <normal_fragment_maps>', FRAG_NORM).replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal=normalize(tbn*vec3(sD*n2.x*.5+pn_*n2.y*.5+sG,1.));\n#endif').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-sGr;\n#endif');
    else f = f.replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef PAT\nvec3 ptC=texture2D(uPat,vUvR*uPatT).rgb; diffuseColor.rgb=ptC;\n#endif');
    // 笠：電球が裏にある面は、電球からの遠さと傾きで明るさが落ちる（面に正対する所が最も明るく、cosの3乗で暗くなる）。視線の先に電球がある所はにじんで明るい
    if (def.shade) f = f.replace('#include <emissivemap_fragment>', `{ vec3 sP=-vViewPosition,sV_=normalize(vViewPosition),sNo=normalize(vNormal); float bd=1e3,shK=1.; vec3 bl=vec3(0.);\n#if NUM_POINT_LIGHTS>0\nfor(int i=0;i<NUM_POINT_LIGHTS;i++){ vec3 q=pointLights[i].position-sP; float d=length(q); if(d<bd&&dot(pointLights[i].color,vec3(1.))>1e-4){ bd=d; bl=q; } }\n#endif\nif(bd<.55){ vec3 l=bl/bd; float cs=dot(sNo,l)*(gl_FrontFacing?1.:-1.),c3=pow(abs(cs),${def.tint ? '2.6' : '1.6'}),rb=length(cross(sV_,bl)); float hot=exp(-rb*rb/(${def.tint ? '.0022' : '.0045'}))*smoothstep(.0,-.03,dot(bl,sV_)); shK=cs>0.?1.25:.30+.82*c3+hot*${def.tint ? '.55' : '.4'}; } totalEmissiveRadiance*=shK*mix(.72,1.05,smoothstep(0.,.7,abs(dot(sNo,sV_)))); }\n${T ? `totalEmissiveRadiance*=mix(1.,clamp(1.+(1.-dot(sC,vec3(.3333)))*${(def.bk || 1.1).toFixed(1)},.45,1.6),shW);` : ''}\n#ifdef PAT\ntotalEmissiveRadiance*=${T ? 'texture2D(uPat,P0*uPatT).rgb' : 'ptC'}*1.25;\n#endif`);
    f = f.replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', 'vec3 r0=reflectVec,pm=vec3(0.); float pt=0.; if(inRoom()){ pm=(mix(uBoxMin,uBoxMax,step(0.,r0))-vWP)/(r0+1e-5); pt=max(min(min(pm.x,pm.y),pm.z),0.); reflectVec=normalize(vWP+r0*pt-uEnvPos);} vec4 envMapColor = textureCubeUV( envMap, reflectVec, roughness ); if(inRoom()) envMapColor.rgb=openW(envMapColor.rgb,r0,pm,pt,roughness);'));
    f = f.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nvec3 wN=inverseTransformDirection(geometryNormal,viewMatrix);\n#ifdef FUR\nwN=normalize(vec3(wN.x,mix(max(wN.y,.6),wN.y,smoothstep(.015,.05,vWP.y)),wN.z)); /* 床ぎわへ垂れた毛は、床の照り返しだけを拾うと色の帯になる */\n#endif\nvec3 giv,gp=vWP+wN*.03; if(uGIOn>.5&&gp.y>-.004&&gp.y<uBoxMax.y+.02&&gp.x<uBoxMax.x+.02&&gp.z<uBoxMax.z+.02&&gp.x>uBoxMin.x-.172&&gp.z>uBoxMin.z-.172){ if(uGT>.5){ vec3 wG=inverseTransformDirection(nonPerturbedNormal,viewMatrix); giv=texture2D(uAO,gl_FragCoord.xy/uRes).rgb*giR(vWP,wG,wN);\n#ifdef FUR\nfloat kE=(1.-smoothstep(.45,.95,wG.y))*(1.-smoothstep(.02,.05,vWP.y)); if(kE>.01) giv=mix(giv,giE(vWP,wN),kE); /* 敷物の縁の毛は、画面にある側面や床の値を借りない */\n#endif\n} else giv=giE(vWP,wN); } else giv=mix(uFlatBot,uFlatTop,wN.y*.5+.5); irradiance=vec3(0.); iblIrradiance=giv;\n#if defined(USE_ENVMAP)&&defined(RE_IndirectSpecular)\nif(uGIOn>.5){ float gl=dot(giv,vec3(.3333))*.3183; float rl=dot(radiance,vec3(.3333))+1e-4; radiance*=uSpec*mix(1.,clamp(gl*1.6/rl,0.,1.),material.roughness*.85); if(uSSR>.5&&material.roughness<.66){ vec3 sNn=geometryNormal; float sRo=material.roughness;\n#ifdef USE_ANISOTROPY\nfloat ax=fract(sIgn(gl_FragCoord.xy+91.)+uFr*.6180339)*2.-1.; sNn=normalize(sNn+material.anisotropyT*ax*abs(ax)*.6); sRo*=.6;\n#endif\nvec4 sr=ssr(-vViewPosition,sNn,geometryViewDir,sRo); sr.rgb*=min(1.,(gl*4.5+.004)/(dot(sr.rgb,vec3(.3333))+1e-4)); radiance=mix(radiance,sr.rgb,sr.a);\n#ifdef USE_CLEARCOAT\nvec4 sc=ssr(-vViewPosition,geometryClearcoatNormal,geometryViewDir,.09); sc.rgb*=min(1.,(gl*7.+.004)/(dot(sc.rgb,vec3(.3333))+1e-4)); clearcoatRadiance=mix(clearcoatRadiance,sc.rgb,sc.a);\n#endif\n} }\n#endif');
    f = f.replace('#include <aomap_fragment>', 'float ao=uGIOn>.5?texture2D(uAO,gl_FragCoord.xy/uRes).a:1.; vec3 aA=diffuseColor.rgb; vec3 mb=max(vec3(ao),((ao*(2.0404*aA-.3324)-(4.7951*aA-.6417))*ao+(2.7552*aA+.6903))*ao); reflectedLight.indirectDiffuse*=mb; reflectedLight.indirectSpecular*=mix(1.,ao,.85); reflectedLight.directDiffuse*=mix(1.,ao,.25);\n#ifdef FUZZ\n{ float fzk=mix(1.-uFz.y,1.+uFz.x,pow(1.-saturate(dot(normal,geometryViewDir)),uFz.z)); reflectedLight.directDiffuse*=fzk; reflectedLight.indirectDiffuse*=fzk; }\n#endif');
    // ガラス：透けても映り込みは薄めず足す。斜めに見るほど色が濃い。すりガラスは、後ろの物が離れるほど見えなくなる
    if (def.glass) f = f.replace('if(uGT>.5) giv=', 'if(false) giv=').replace('float ao=uGIOn>.5?texture2D(uAO,gl_FragCoord.xy/uRes).a:1.;', 'float ao=1.;').replace('#include <opaque_fragment>', `float gN=abs(dot(normalize(vNormal),geometryViewDir)),gF=.06+.94*pow(1.-gN,5.),gA=1.-pow(1.-min(opacity,.98),1./max(gN,.22));\n${def.frost ? 'float gz=uNF.x*uNF.y/(uNF.y-texture2D(uDep,gl_FragCoord.xy/uRes).r*(uNF.y-uNF.x))-vViewPosition.z; gA=mix(opacity,.9,inRoom()?smoothstep(.0,.3,gz):.45); totalDiffuse*=vec3(.62,.68,.66);' : 'totalDiffuse*=vec3(.42,.52,.48);'}\ngl_FragColor=vec4(totalDiffuse*gA+totalSpecular,gA+(1.-gA)*gF);`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `m${def.tint ? 1 : 0}${def.shade ? 1 : 0}${m.userData.fur ? 1 : 0}${def.glass ? (def.frost ? 2 : 1) : 0}${def.bk ? 'b' : ''}`;
}
export const col = (hex) => new THREE.Color(hex);
// 模様の画像。同じ模様と色は使い回し、使われなくなった物から捨てる
const pcache = new Map(); let ptick = 0;
function patTex(pat) { const P = PATTERNS[pat.id], cs = fillColors(pat.colors, P.n), key = pat.id + cs.join(); let e = pcache.get(key); if (!e) { const cv = patCanvas(pat.id, cs), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; e = { t, n: 0, key, avg: patAvg(cv) }; pcache.set(key, e); } e.u = ++ptick; if (pcache.size > 16) for (const q of [...pcache.values()].filter((x) => !x.n && x !== e).sort((a, b) => a.u - b.u).slice(0, pcache.size - 16)) { q.t.dispose(); pcache.delete(q.key); } return e; }
function setPat(m, pat) { const o = m.userData.patE, e = patTex(pat), P = PATTERNS[pat.id], s = pat.scale || 1; e.n++; if (o) o.n--; m.userData.patE = e; m.userData.pat = pat; m.userData.u.uPat.value = e.t; m.userData.u.uPatT.value.set(1 / (P.tile[0] * s), 1 / (P.tile[1] * s)); m.color.setRGB(...e.avg); }
export function makeMat(kind, color, o = {}) {
  const d = kind === 'metal' && o.r < 0.06 ? MATS.mirror : MATS[kind] || MATS.paint; const p = { color: col(color), roughness: o.r ?? d.r, metalness: d.m || 0 }, print = d === MATS.print || d === MATS.printgloss;
  let m; if (d.cc || d.glass || d.ani) { m = new THREE.MeshPhysicalMaterial(p); if (d.cc) { m.clearcoat = d.cc; m.clearcoatRoughness = 0.08; } if (d.ani) { m.anisotropy = d.ani; m.anisotropyRotation = Math.PI / 2; } } else m = new THREE.MeshStandardMaterial(p);
  m.userData = { kind, def: d, u: d.tint ? surfU(d) : { uPat: { value: null }, uPatT: { value: new THREE.Vector2(1, 1) } }, fur: o.fur ? 1 : 0 }; const D = (m.defines ||= {});
  if (d.tint) { const t = tex(d.tint); m.map = t.tint; m.normalMap = t.normal; m.normalScale.set(d.n, d.n); Object.assign(D, surfD(d)); }
  if (o.fur) { D.FUR = ''; delete D.WEAR; } const pat = o.pat && PATTERNS[o.pat.id] && !print && !d.glass ? { ...o.pat, colors: [...(o.pat.colors || [color])] } : null; if (pat) D.PAT = '';
  if (d.double) { m.side = THREE.DoubleSide; }
  if (d.glass) { m.ior = 1.7; m.transparent = true; m.userData.op = (o.opacity ?? 0.16) / 0.16; m.depthWrite = false; m.side = THREE.DoubleSide; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; }
  if (d.shade) { if (d.tint) D.SHD = d.auto ? 1 : 2; m.emissive = col(color); m.emissiveIntensity = 0; m.side = THREE.DoubleSide; }
  m.envMapIntensity = 1; inject(m, d); if (pat) { setPat(m, pat); m.addEventListener('dispose', () => { if (m.userData.patE) { m.userData.patE.n--; m.userData.patE = null; } }); } setColor(m, color); return m;
}
export function setColor(m, color) { const d = m.userData.def, p = m.userData.pat; if (p) { if (p.colors[0] !== color) setPat(m, { ...p, colors: [color, ...p.colors.slice(1)] }); } else m.color.set(color); if (d.shade) { m.userData.base = p ? col('#ffffff') : m.color.clone(); } if (d.glass) { const q = m.color, t = Math.max(q.r, q.g, q.b) - Math.min(q.r, q.g, q.b); m.opacity = Math.min(0.9, (d.op + (d.frost ? 0 : Math.max(0, t - 0.1) * 0.6)) * m.userData.op); } m.userData.hex = color; }
export function setMap(m, t) { m.map = t; m.needsUpdate = true; }
// 毛足。geometry の表面に短い毛を生やした Mesh を返す。毛のない質感では null。元の形と頂点を共有し、1回の描画で全部の層を描く
export function furOf(geometry, kind, color, pat) {
  const d = MATS[kind]; if (!d || !d.fur) return null; const g = new THREE.InstancedBufferGeometry(); g.index = geometry.index; for (const k in geometry.attributes) g.attributes[k] = geometry.attributes[k]; g.instanceCount = d.fur.n; if (!geometry.boundingSphere) geometry.computeBoundingSphere(); g.boundingSphere = geometry.boundingSphere.clone(); g.boundingSphere.radius += d.fur.len * 1.5; if (!geometry.boundingBox) geometry.computeBoundingBox(); g.boundingBox = geometry.boundingBox.clone();
  const me = new THREE.Mesh(g, makeMat(kind, color, { pat, fur: 1 })); me.layers.set(1); me.raycast = () => {}; me.userData.fur = 1; me.receiveShadow = true; return me; // 層1：すき間の影の下描きには出さない（毛先が影の元になると縁が黒ずむ）
}
// 書き出し用：模様つきの色を1枚に焼く。戻り値の .tile が実寸(m)。暗い大理石の筋は画面と同じく白く抜く
export function patToCanvas(kind, color, pat, size = 1024) {
  const d = MATS[kind] || MATS.paint, src = d.tint ? readTile(d.lay && d.bake ? kind : d.tint, 'tint') : null, P = pat && PATTERNS[pat.id], s = (pat && pat.scale) || 1, tl = P ? [P.tile[0] * s, P.tile[1] * s] : src ? src.tile : [1, 1], k = size / Math.max(...tl), w = Math.max(16, Math.round(tl[0] * k)), h = Math.max(16, Math.round(tl[1] * k)), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d', { willReadFrequently: true });
  if (P) cx.drawImage(patCanvas(pat.id, fillColors(pat.colors || [color], P.n)), 0, 0, w, h); else { cx.fillStyle = color; cx.fillRect(0, 0, w, h); } cv.tile = tl; if (!src) return cv; const im = cx.getImageData(0, 0, w, h), a = im.data, L = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 255; L[i] = x < 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }
  const nx = Math.max(1, Math.round(tl[0] / src.tile[0])), ny = Math.max(1, Math.round(tl[1] / src.tile[1])); for (let y = 0; y < h; y++) { const v = Math.floor((1 - (y + 0.5) / h) * ny * src.h) % src.h; for (let x = 0; x < w; x++) { const q = (v * src.w + (Math.floor(((x + 0.5) / w) * nx * src.w) % src.w)) * 4, i = (y * w + x) * 4; const R0 = L[a[i]], G0 = L[a[i + 1]], B0 = L[a[i + 2]], dk = d.deep ? 1 - THREE.MathUtils.smoothstep(R0 * 0.3 + G0 * 0.5 + B0 * 0.2, 0.04, 0.16) : 0; for (let c = 0; c < 3; c++) { const o = c ? (c === 1 ? G0 : B0) : R0, t = src.buf[q + c] / 127.5; a[i + c] = toSRGB(o * t * (1 - dk) + (o * (0.86 + 0.14 * t) + Math.pow(Math.max(1.02 - t, 0) * 1.5, 1.8) * 0.4) * dk); } } } cx.putImageData(im, 0, 0); return cv;
}
export { PATTERNS };
export { prewarm } from './tex.js';
