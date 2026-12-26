// 窓の外の遠い景色。写真でピントを部屋に合わせた時のように、少しぼけた木立・街・海・山を1回だけ描いて取っておく。
// 物の色・日なた・かすみ・灯りを分けて持ち、空と太陽の色は描く時に掛けるので、時刻や天気が変わっても描き直さない
import * as THREE from 'three';
export const VB = [-2.6, -1.95, 5.8, 3.5];
const HEAD = `precision highp float; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; `;
const VS = 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DRAW = `${HEAD}uniform int uK; uniform vec4 uB;
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13+p.y); } float h1(float x){ return h2(vec2(x*1.37+3.1,x*.73+8.7)); }
float vn(vec2 p){ vec2 i=floor(p)+64.,f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float s=0.,a=.5; for(int k=0;k<5;k++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s/.96875; }
float wo(vec2 p){ vec2 i=floor(p)+64.,f=fract(p); float d=1.2; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); d=min(d,length(g+vec2(h2(i+g),h2(i+g+57.))-f)); } return 1.-d; }
float lf(vec2 p){ p+=.05*vec2(vn(p*5.),vn(p*5.+9.)); return wo(p*3.)*.5+wo(p*8.+3.)*.3+wo(p*21.+7.)*.2; }
vec3 A=vec3(0.); vec4 Q=vec4(0.); float C=0.;
void put(float a,vec3 c,float lit,float hz,float em,float up){ a=clamp(a,0.,1.); A=mix(A,c,a); Q=mix(Q,vec4(lit,hz,em,up),a); C=mix(C,1.,a); }
const vec2 L=vec2(-.045,.075);
// 葉の茂み。top より下をおおう。葉のかたまりごとに日なたと陰を付ける
void bush(vec2 p,float top,float s,vec3 c,vec3 c2,float hz,float sd){ vec2 q=p*s+sd; float a=lf(q),b=lf(q+L),e=(top-p.y)+(a-.45)*.42/s; float li=clamp(.36+(a-b)*3.4+(a-.45)*1.1,0.,1.)*mix(.45,1.,smoothstep(.55/s,0.,top-p.y)); put(smoothstep(-.004,.012,e),mix(c,c2,vn(q*2.3+4.))*(.55+.7*a),li,hz,0.,smoothstep(.45,.8,li)); }
// 1本ずつの木。丸い樹冠の左上に日が当たり、すき間から空が見える
void crowns(vec2 p,float s,float y0,vec3 c,vec3 c2,vec3 bk,float hz,float sd,float gap){ float x=p.x*s+sd; for(int k=-1;k<=1;k++){ float i=floor(x)+float(k),r1=h1(i),r2=h1(i+31.),r3=h1(i+77.); vec2 o=vec2((i+.5+(r1-.5)*.7-sd)/s,y0+(r2-.4)*.34/s),R=vec2(.5+.26*r3,.52+.3*r2)/s; vec2 t=p-o; float tw=.035/s*(1.+.6*r1); float bx=o.x+.03*sin(p.y*9.+i*4.)/s; put(smoothstep(tw,tw*.6,abs(p.x-bx))*step(p.y,o.y+R.y*.3)*step(o.y-1.15/s,p.y),bk,.5-(p.x-bx)/tw*.45,hz,0.,0.); vec2 q=p*s*1.5+sd+i*3.7; float a=lf(q),b=lf(q+L),w=lf(p*s*.8+i*9.1); float d=1.-length(t/R)+(a-.45)*.75+(w-.45)*.9; float in2=smoothstep(.0,.05,d)*smoothstep(gap-.05,gap+.05,a+w*.5+.25*clamp(d,0.,1.)); vec2 n=t/R; float g=clamp(.5+dot(n,vec2(-.42,.62)),0.,1.); put(in2,mix(c,c2,vn(q*1.7+4.))*(.5+.8*a),clamp(g*.62+(a-b)*3.+(a-.45)*.8,0.,1.),hz,0.,g*.7); } }
void grass(vec2 p,float top,vec3 c,vec3 c2,float hz){ float d=top-p.y; if(d<0.) return; float z=1./(d+.09); vec2 q=vec2(p.x*z,z*3.); float n=fb(q*2.4),m=fb(vec2(p.x*34.,p.y*90.)/(1.+d*3.)); float li=smoothstep(.40,.58,fb(q*vec2(1.1,1.6)+20.))*(.7+.6*m); put(smoothstep(0.,.02,d),mix(c,c2,smoothstep(.3,.7,n))*(.62+.76*m),li*.85,hz*exp(-d*3.2),0.,.9); }
void main(){ vec2 p=uB.xy+vUv*uB.zw; float y=p.y;
 // 雲：濃い所と、日の当たるふち
 { float z=1./(max(y,-1.)+1.75); vec2 q=vec2(p.x*z*1.25+4.,z*4.2); vec2 w=vec2(fb(q*1.3),fb(q*1.3+5.)); float a=fb(q*1.15+w*.9),b=fb(q*1.15+w*.9+vec2(-.09,-.12)); float d=smoothstep(.43,.66,a); float ci=smoothstep(.5,.85,fb(vec2(p.x*.9+p.y*.7,p.y*4.6-p.x*.5)+w*.7+30.))*.35; o2=vec4(max(d,ci),clamp(.62+(a-b)*3.2-.35*smoothstep(.55,.85,a),0.,1.),0.,1.); }
 if(uK==0||uK>=5){ // 木立・冬・桜・紅葉
  bool fu=uK==5,sa=uK==6,mo=uK==7; vec3 fr=fu?vec3(.13,.12,.11):sa?vec3(.42,.24,.27):mo?vec3(.26,.11,.05):vec3(.07,.12,.045), f2=fu?vec3(.17,.15,.13):sa?vec3(.60,.38,.41):mo?vec3(.38,.19,.05):vec3(.12,.17,.05), md=fu?vec3(.10,.09,.08):sa?vec3(.60,.33,.38):mo?vec3(.42,.09,.03):vec3(.055,.115,.03), m2=fu?vec3(.14,.12,.10):sa?vec3(.80,.55,.60):mo?vec3(.62,.25,.04):vec3(.12,.19,.045), gr=fu?vec3(.22,.18,.12):mo?vec3(.16,.13,.05):vec3(.075,.125,.035), g2=fu?vec3(.30,.25,.17):mo?vec3(.40,.16,.05):sa?vec3(.34,.27,.19):vec3(.14,.19,.055), bk=vec3(.085,.068,.055);
  bush(p,-.02+.34*fb(vec2(p.x*1.1+3.,1.)),1.5,fr,f2,fu?.80:.66,11.); bush(p,-.26+.30*fb(vec2(p.x*1.6+9.,4.)),1.9,fr*.9,f2*.9,fu?.66:.46,29.); grass(p,-.44+.10*fb(vec2(p.x*.8,2.)),gr,g2,.42);
  if(fu){ for(int k=0;k<3;k++){ float f=float(k),x=p.x*(3.4-f*.8)+f*5.3; for(int j=-1;j<=1;j++){ float i=floor(x)+float(j),u=x-i-.5-(h1(i+f*9.)-.5)*.7-(y+.6)*(h1(i+4.)-.5)*.35-.03*sin(y*7.+i); float w=(.055+.03*h1(i))*(1.-smoothstep(-.6,1.6,y)*.75); put(smoothstep(w,w*.5,abs(u))*smoothstep(-.72-f*.12,-.68-f*.12,y),bk*1.2,.5-u/w*.45,.60-f*.2,0.,.2); } } }
  else { crowns(p,1.55,.10,md,m2,bk,.30,3.7,.50); crowns(p,1.05,.22,md,m2,bk,.13,8.2,.52); }
  bush(p,-1.02+.34*fb(vec2(p.x*1.3+5.,8.)),1.25,sa||mo?vec3(.05,.085,.03):md*.8,sa||mo?vec3(.10,.13,.04):m2*.8,.03,47.);
 } else if(uK==1){ // 街
  bush(p,-.30+.2*fb(vec2(p.x*.9,1.)),1.3,vec3(.16,.19,.17),vec3(.2,.22,.19),.86,3.);
  for(int k=0;k<4;k++){ float f=float(k),sc=mix(4.6,1.9,f/3.),x=p.x*sc+f*7.3,i=floor(x),u=fract(x),r=h1(i+f*31.),r2=h1(i+f*17.+5.),top=.42-f*.36+(r-.35)*(.75-f*.13),hz=.70-f*.2; if(r2<.12) top-=.35; float e=smoothstep(.0,.004,top-y)*step(.035,u); float sf=step(.72+.12*r2,u); vec3 b=mix(mix(vec3(.62,.58,.52),vec3(.34,.30,.28),r2),r>.7?vec3(.44,.25,.18):vec3(.42,.45,.48),step(.55,r)); float fl=mix(34.,15.,f/3.),nw=floor(mix(5.,8.,r2)); vec2 w=vec2(u*nw,(top-y)*fl),wi=floor(w),wf=fract(w); float on=step(.2,wf.x)*step(wf.x,.82)*step(.3,wf.y)*step(wf.y,.86)*step(.7,w.y)*step(.05,u); if(r>.6&&r<.85) on=step(.34,wf.y)*step(.7,w.y); float lt=step(.74,h2(wi+vec2(i*7.,f*3.))); float cr=step(w.y,.35); b*=.86+.2*vn(vec2(u*3.,y*6.)); vec3 g=mix(b,vec3(.10,.13,.16)*(1.+h2(wi+3.)),on*.85); put(e,g*mix(1.,.62,sf),mix(.85,.08,sf)*(1.-.45*on)+cr*.1,hz,on*lt*(.25+.75*h2(wi+9.)),cr); }
  bush(p,-1.02+.36*fb(vec2(p.x*1.2+5.,8.)),1.5,vec3(.045,.085,.03),vec3(.1,.14,.045),.05,47.);
 } else if(uK==2){ // 海
  float hz=-.20,d=hz-y; for(int k=0;k<2;k++){ float f=float(k),c=k==0?-.75:.95,w=k==0?.62:.95,t=1.-abs(p.x-c)/w,tp=hz+(k==0?.10:.17)*pow(max(t,0.),.7)*(.62+.5*fb(vec2(p.x*7.,f))); put(step(0.,t)*smoothstep(0.,.006,tp-y),vec3(.10,.14,.08),.3+.6*fb(p*vec2(9.,16.)),k==0?.74:.56,0.,.3); }
  if(d>0.){ float z=1./(d+.035); vec2 q=vec2(p.x*z*.9,z*2.6); float n=fb(q*vec2(1.,2.2)),m=fb(q*vec2(2.6,6.)+9.); float sw=smoothstep(.35,.75,n); vec3 wc=mix(vec3(.30,.47,.56),mix(vec3(.05,.20,.25),vec3(.08,.30,.32),sw),smoothstep(0.,.5,d)); float gl=smoothstep(.60,.78,m)*exp(-pow((p.x-.15)*1.1,2.))*smoothstep(.0,.03,d)*exp(-d*1.2); put(smoothstep(0.,.005,d),wc*(.75+.5*m),.35+.4*m,.5*exp(-d*9.),gl,0.); float sh=-1.16+.05*sin(p.x*2.1)+.07*fb(vec2(p.x*2.,3.)),k=y-sh; put(smoothstep(.13,.0,k)*.6,vec3(.22,.42,.40),.7,0.,0.,0.); put(smoothstep(.0,.012,.03-abs(k-.01)+.045*(fb(p*11.)-.5)),vec3(.85,.88,.88),.9,0.,0.,.5); put(smoothstep(0.,.02,-k),mix(vec3(.42,.34,.24),vec3(.62,.53,.40),smoothstep(0.,.18,-k))*(.86+.28*fb(p*24.)),.75,0.,0.,.9); }
 } else if(uK==3){ // 山
  for(int k=0;k<5;k++){ float f=float(k),s=1.+f*.35,x=p.x*s+f*5.7; float rg=0.,a=.5; vec2 q=vec2(x*.9+f*3.,f*4.); for(int j=0;j<5;j++){ rg+=a*(1.-abs(vn(q)*2.-1.)); q=q*2.07+3.1; a*=.48; } float top=(k==0?.30:.20-f*.30)+(rg-.55)*(k==0?1.05:.62-f*.05),d=top-y; if(d<0.) continue; vec2 g=vec2(x*2.2+d*1.1*sin(x*2.+f),d*1.6+f*9.); g+=.25*vec2(fb(g*2.),fb(g*2.+7.)); float r1=0.,r2=0.; a=.55; vec2 u=g; for(int j=0;j<4;j++){ r1+=a*(1.-abs(vn(u)*2.-1.)); r2+=a*(1.-abs(vn(u+vec2(.10,-.03))*2.-1.)); u=u*2.1+4.; a*=.5; } float li=clamp(.46+(r1-r2)*2.6,0.,1.); float fo=lf(p*(3.+f*.6)+f*3.); vec3 c=k==0?vec3(.20,.21,.24):mix(vec3(.10,.15,.11),vec3(.06,.12,.035),f/4.); c=mix(c,c*vec3(1.7,1.45,.8),smoothstep(.45,.7,fb(g*1.3+4.))*step(1.,f)); if(k>0) c*=.55+.9*fo; float sn=k==0?smoothstep(.30,.02,d-.16*r1):0.; c=mix(c,vec3(.86,.89,.94),sn); put(smoothstep(0.,.005,d),c,li*(k>1?.6+.7*fo:1.),(.66-f*.15)*mix(1.,1.2,smoothstep(.0,.5,d)),0.,.5); }
  bush(p,-1.12+.34*fb(vec2(p.x*1.3+5.,8.)),1.35,vec3(.045,.09,.03),vec3(.1,.15,.04),.03,47.);
 }
 o0=vec4(sqrt(A),C); o1=Q; }`;
const SOFT = `${HEAD}uniform sampler2D a,b,c; uniform vec2 px; uniform float uR; void main(){ vec4 s=vec4(0.),t=vec4(0.),u=vec4(0.); float W=0.; for(int i=0;i<36;i++){ float r=sqrt((float(i)+.5)/36.),g=float(i)*2.3999632; vec2 q=vUv+vec2(cos(g),sin(g))*r*uR*px; vec4 m=texture(a,q); m.rgb*=m.rgb; s+=vec4(m.rgb*m.a,m.a); t+=texture(b,q)*m.a; u+=texture(c,q); W+=1.; } o0=vec4(sqrt(s.rgb/max(s.a,1e-3)),s.a/W); o1=t/max(s.a,1e-3); o2=u/W; }`;
const done = new Map();
// GPUとの接続が切れると絵が消えるので、戻った時に同じ入れ物へ描き直す（窓の材質は入れ物を覚えたまま）
export const redrawViews = (r) => done.forEach((v, k) => draw(r, k, v.small, v.t));
// 景色 k の絵。同じ景色は使い回す
export function viewTex(r, k, small) { let v = done.get(k); if (!v) done.set(k, (v = { small, t: draw(r, k, small) })); return v.t; }
function draw(r, k, small, into) {
  const w = small ? 464 : 1160, h = small ? 280 : 700, T = () => { const t = new THREE.WebGLRenderTarget(w, h, { count: 3, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.textures.forEach((x) => { x.wrapS = THREE.MirroredRepeatWrapping; }); return t; }; const a = T(), b = into || T();
  const M = (fs, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.Camera(), o = r.getRenderTarget(); q.frustumCulled = false;
  const go = (m, t) => { q.material = m; r.setRenderTarget(t); r.render(q, cam); m.dispose(); }; go(M(DRAW, { uK: { value: k }, uB: { value: new THREE.Vector4(...VB) } }), a); go(M(SOFT, { a: { value: a.textures[0] }, b: { value: a.textures[1] }, c: { value: a.textures[2] }, px: { value: new THREE.Vector2(1 / w, 1 / h) }, uR: { value: small ? 1.6 : 3.6 } }), b); r.setRenderTarget(o); a.dispose(); q.geometry.dispose(); return b;
}
