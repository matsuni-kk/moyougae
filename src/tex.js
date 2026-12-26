// 質感をその場で描く。画像ファイルは使わない。
// tint=色むら(0.5が基準)＋a:つやの差、normal=凹凸(xyz)＋a:高さ。1種類ずつ、使う時に初めて作る
import * as THREE from 'three';

const NOISE = `
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy);}
vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx);}
float vn(vec2 p, vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,per),b=mod(i+1.,per); return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y);}
vec2 gd(vec2 i){ float a=h1(i)*6.2831853; return vec2(cos(a),sin(a)); }
float gn(vec2 p, vec2 per){ vec2 i=floor(p),f=fract(p); vec2 w=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,per),b=mod(i+1.,per); return .5+.72*mix(mix(dot(gd(a),f),dot(gd(vec2(b.x,a.y)),f-vec2(1.,0.)),w.x),mix(dot(gd(vec2(a.x,b.y)),f-vec2(0.,1.)),dot(gd(b),f-1.),w.x),w.y);}
float fbm(vec2 p, vec2 per){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*gn(p+float(i)*17.,per); p*=2.; per*=2.; a*=.5;} return s/.97;}
// 斜めに流れるノイズ。p=M*u（M=(a,b,c,d) は整数）のとき、格子点の番号を1枚の中へ折り返して端をつなぐ
vec2 sk(vec2 n, vec4 m, float sd){ float D=abs(m.x*m.w-m.y*m.z); return mod(vec2(m.w*n.x-m.y*n.y,m.x*n.y-m.z*n.x),D)+sd; }
float gs(vec2 p, vec4 m, float sd){ vec2 i=floor(p),f=fract(p); vec2 w=f*f*f*(f*(f*6.-15.)+10.),X=vec2(1.,0.),Y=vec2(0.,1.); return .5+.72*mix(mix(dot(gd(sk(i,m,sd)),f),dot(gd(sk(i+X,m,sd)),f-X),w.x),mix(dot(gd(sk(i+Y,m,sd)),f-Y),dot(gd(sk(i+1.,m,sd)),f-1.),w.x),w.y);}
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
// x:近い点までの距離 y:隣との境までの正確な距離 zw:粒ごとの乱数
vec4 vor(vec2 p, vec2 per, float j){ vec2 n=floor(p),f=fract(p),mg=vec2(0.),mr=vec2(0.),id=vec2(0.); float md=8.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(n+g,per),r=g+.5+j*(h2(c)-.5)-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;id=c;} } float b=8.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 g=mg+vec2(x,y),r=g+.5+j*(h2(mod(n+g,per))-.5)-f; if(dot(mr-r,mr-r)>1e-5) b=min(b,dot(.5*(mr+r),normalize(r-mr))); } return vec4(sqrt(md),b,h1(id+3.7),h1(id+91.1)); }
// 線（繊維・毛・藁）をばらまく。x:断面の丸み y:乱数 z:重なり順 w:線に沿った位置。dir<0で向きは自由
vec4 strand(vec2 p, vec2 per, float len, float wid, float curl, float dir, float spr, float dens){ vec2 n=floor(p),f=fract(p); vec4 R=vec4(0.,0.,-1.,0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(n+g,per); vec3 r=h3(c),k=h3(c+51.3); if(k.z>dens) continue; vec2 d=rot(dir<0.?r.z*6.2831:dir+(r.z-.5)*spr)*(f-g-.5-(r.xy-.5)*.8); float t=d.x/len; if(abs(t)>1.) continue; float v=d.y-curl*(k.x-.5)*(t*t-.35)*len-curl*.22*sin(t*5.+k.y*6.)*len*(k.y-.5); float w=wid*(.6+.7*k.y)*sqrt(1.-t*t*.75); float q=abs(v)/w; if(q<1.&&k.x>R.z) R=vec4(sqrt(1.-q*q),r.x,k.x,t); } return R; }
`;

// t:1枚が覆う実寸(m) s:画素数 a:凹凸の高さ(mm) g:描き方。u=0..1。c:色むら h:高さ r:つやの差。
// ゆるい起伏は8bitで段になるため、aは大きめに持ち、mat.js の n で実際の強さへ戻す
export const TILES = {
  wood: { t: [1.7, 0.5], s: [1024, 1024], a: 0.5, g: `
    float x=u.x,y=u.y,e=sin(3.14159*y); float w1=fbm(u*vec2(2.,3.),vec2(2.,3.))-.5,w2=gn(u*vec2(5.,9.),vec2(5.,9.))-.5;
    float z=.30+.21*sin(6.2831*(x+.13))+.035*sin(6.2831*(2.*x+.41))+w1*.13; float te=.5-abs(y-.5),d=sign(y-.5)*(.50398-sqrt(te*te+.004))+(.05*sin(6.2831*(x+.6))+w1*.08+w2*.012)*e;
    float R=sqrt(d*d+z*z*.4)*30.; R+=.5*vn(vec2(R*.45,1.),vec2(64.))+w2*.22; float i=floor(R),t=fract(R),st=.35+.9*h1(vec2(i,3.));
    float late=smoothstep(.12,.88,t)*(1.-smoothstep(.90,1.,t))*st;
    float f1=vn(vec2(x*24.,y*230.),vec2(24.,230.)),f2=vn(vec2(x*60.,y*470.),vec2(60.,470.)),f3=vn(vec2(x*6.,y*64.),vec2(6.,64.));
    float po=smoothstep(.66,.90,vn(vec2(x*96.,y*430.),vec2(96.,430.)))*(.35+.65*(1.-t)); float dash=smoothstep(.76,.95,vn(vec2(x*38.,y*390.)+7.,vec2(38.,390.))),bd=vn(vec2(x*3.,y*13.)+5.,vec2(3.,13.))-.5;
    c=mix(vec3(1.17,1.15,1.12),vec3(.70,.61,.52),clamp(late*.60,0.,1.)); c*=1.-.20*(f1-.5)-.16*(f2-.5)-.24*(f3-.5); c*=1.-vec3(.20,.25,.30)*bd; c*=1.012-vec3(.22,.25,.28)*po-vec3(.16,.18,.20)*dash; c*=.93+.15*fbm(u*vec2(3.,8.)+4.,vec2(3.,8.));
    h=.7-.30*po-.24*dash-.12*late+.10*f1; r=.15*po+.14*dash-.08*late+.07*(f3-.5)+.06*bd;` },
  linen: { t: [0.24, 0.24], s: [1024, 1024], a: 0.55, snap: 48, g: `
    vec2 p=u*96.,i=floor(p),f=fract(p)-.5; float N=96.;
    float a1=vn(vec2(p.x*.125,i.y),vec2(12.,N)),a2=vn(vec2(p.x*.5,i.y+.0)+vec2(0.,40.),vec2(48.,N)),b1=vn(vec2(i.x,p.y*.125),vec2(N,12.)+0.),b2=vn(vec2(i.x+50.,p.y*.5),vec2(N,48.));
    float wa=.30+.19*smoothstep(.35,.95,a1)+.06*a2,wb=.30+.15*smoothstep(.4,.95,b1)+.06*b2; float s=mod(i.x+i.y,2.)<.5?1.:-1.;
    float pa=1.-pow(abs(f.y)/wa,2.),pb=1.-pow(abs(f.x)/wb,2.); float za=pa>0.?.42+.30*s*cos(3.14159*f.x)+.28*sqrt(pa):0.,zb=pb>0.?.42-.30*s*cos(3.14159*f.y)+.28*sqrt(pb):0.;
    bool A=za>zb; h=max(za,zb); float th=A?h1(vec2(i.y,1.)):h1(vec2(i.x,2.)),sl=A?a1:b1; float tw=sin((A?f.x*2.2+p.x*0.+f.y*2.4:f.y*2.2+f.x*2.4)*6.2831);
    float nep=smoothstep(.93,.99,vn(u*70.+5.,vec2(70.))); c=vec3(.52+.62*h)*(.86+.24*th+.10*(sl-.5)+.05*tw*.6); c*=mix(vec3(1.),vec3(1.03,1.,.955),th); c+=.10*nep; h+=.05*tw+.12*nep; r=.03*(1.-h);` },
  tweed: { t: [0.24, 0.24], s: [768, 768], a: 0.7, snap: 4, g: `
    vec2 p=u*96.; vec2 i=floor(p),f=fract(p)-.5; float zz=abs(mod(i.x,24.)-12.); float s=mod(i.y+zz,4.)<2.?1.:-1.; bool A=s>0.;
    float hp=A?sqrt(max(0.,1.-pow(abs(f.x)/.52,2.))):sqrt(max(0.,1.-pow(abs(f.y)/.52,2.))); float th=A?h1(vec2(i.x,floor(p.y/7.))):h1(vec2(floor(p.x/7.),i.y+31.)); float tw=sin((f.x+f.y*(A?1.6:-1.6))*8.); h=.25+.6*hp+.08*tw;
    float nep=smoothstep(.82,.92,vn(u*52.+3.,vec2(52.))),np=h1(floor(u*52.)); c=vec3(A?1.16:.66)*(.62+.46*hp)*(.82+.36*th); vec3 k=np<.33?vec3(1.5,1.18,.8):np<.66?vec3(.75,.95,1.1):vec3(1.5,1.45,1.35); c=mix(c,k*(.7+.4*hp),nep*.75); h+=.25*nep; r=.02;` },
  corduroy: { t: [0.24, 0.24], s: [512, 512], a: 2.2, snap: 40, g: `
    float x=u.x*40.+.10*(gn(u*vec2(12.,9.),vec2(12.,9.))-.5),fx=fract(x)-.5,id=floor(x); float cr=sqrt(max(0.,1.-pow(abs(fx)/.43,2.))); float fz=vn(vec2(u.x*240.,u.y*150.),vec2(240.,150.)),tf=vn(vec2(mod(id,40.)*3.,u.y*70.),vec2(120.,70.)),n=fbm(u*5.,vec2(5.));
    h=.12+.75*cr*(.86+.14*tf)+.10*fz; c=vec3(.42+.70*cr)*(.88+.20*fz)*(.935+.10*tf+.05*n); r=.04*(1.-cr);` },
  boucle: { t: [0.25, 0.25], s: [1024, 1024], a: 3.4, g: `
    float H=0.,T=.5,Q=0.; for(int l=0;l<3;l++){ float s=l==0?22.:l==1?29.:37.; vec2 p=u*s+float(l)*.37,n=floor(p),f=fract(p); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec3 k=h3(mod(n+g,vec2(s))+float(l)*19.+.5); vec2 d=rot(k.z*6.2831)*(f-g-.5-(k.xy-.5)*.8); d.y*=1.+.7*k.x; float R=.30+.26*k.y,w=.155+.05*k.z; float an=atan(d.y,d.x); R*=1.+.12*sin(an*2.+k.x*6.); float q=(length(d)-R)/w; if(abs(q)<1.){ float tu=sqrt(1.-q*q),z=.22+.20*k.x+.16*sin(an+k.y*6.)-float(l)*.05+.36*tu+.035*sin(an*R*46.+q*2.6); if(z>H){ H=z; T=k.y; Q=tu; } } } }
    float fz=vn(u*230.,vec2(230.)); h=max(H,.24+.12*fz); c=vec3(mix(.86,1.05,smoothstep(.18,.80,h)))*(.95+.07*T)*(.97+.05*fz)*(.92+.08*Q); r=.0;` },
  velvet: { t: [0.4, 0.4], s: [512, 512], a: 0.3, g: `
    float m=gs(vec2(171.*u.x+98.*u.y,187.*u.y-83.*u.x),vec4(171.,98.,-83.,187.),3.),k=gs(vec2(103.*u.x+22.*u.y,31.*u.y-9.*u.x),vec4(103.,22.,-9.,31.),9.),l=gs(vec2(38.*u.x+5.*u.y,9.*u.y-2.*u.x),vec4(38.,5.,-2.,9.),17.); h=.45*m+.35*k+.2*l; c=vec3(1.+.30*(m-.5)+.20*(k-.5)+.07*(l-.5)); r=.10*(m-.5)+.06*(k-.5);` },
  leather: { t: [0.22, 0.22], s: [1024, 1024], a: 0.62, g: `
    vec2 wp=vec2(fbm(u*10.,vec2(10.)),fbm(u*10.+3.,vec2(10.)))-.5; vec4 v=vor(u*62.+wp*4.,vec2(62.),.95),w=vor(u*126.+wp*5.+9.,vec2(126.),.95); float pb=1.-exp(-v.y*8.),fn=1.-exp(-w.y*8.);
    float n=fbm(u*4.+7.,vec2(4.)),mk=smoothstep(.42,.66,fbm(u*5.+2.,vec2(5.))); float cr=(1.-smoothstep(0.,.035,abs(gn(u*vec2(9.,5.)+wp*3.,vec2(9.,5.))-.5)))*mk,c2=(1.-smoothstep(0.,.03,abs(gn(u*vec2(7.,13.)+wp*3.+5.,vec2(7.,13.))-.5)))*mk; float cv=max(cr,c2*.8); float pore=(1.-smoothstep(.06,.16,w.x))*step(.72,w.z);
    h=.60*pb*(.75+.35*v.z)+.24*fn-.42*cv-.18*pore+.12*n; c=vec3(.74+.20*pb+.08*fn)*(.90+.20*n)*(.95+.09*v.z)*(1.-.16*pore)*(1.+.10*cv); r=.20*(1.-pb)+.10*(1.-fn)+.16*(n-.5)-.10+.08*cv;` },
  knit: { t: [0.24, 0.24], s: [768, 768], a: 5.5, snap: 8, snapY: 11, g: `
    vec2 p=u*vec2(16.,22.); p.x+=.05*(vn(u*vec2(9.,14.),vec2(9.,14.))-.5); float cx=floor(p.x),fx=fract(p.x)-.5,ax=abs(fx),sd=sign(fx); float t=p.y-ax*1.5+.05*(vn(vec2(cx*3.,p.y),vec2(48.,22.))-.5),fy=fract(t),iy=mod(floor(t),22.); float s=(ax-.255)/.245; float tu=sqrt(max(0.,1.-s*s)); float ov=.42+.58*smoothstep(0.,.42,fy)*(1.-.42*smoothstep(.62,1.,fy));
    float ply=.5+.5*sin(6.2831*(s*.62+fy*1.75)),fz=vn(vec2(p.x*22.,p.y*16.),vec2(352.,352.)),fl=vn(vec2((s*.6+fy*1.75)*6.+cx*7.,t*3.),vec2(997.)); float id=h1(vec2(mod(cx,16.)*2.+step(0.,fx),iy));
    h=tu*ov*(.80+.20*ply)+.05*fz; c=vec3(.40+.80*tu*ov)*(.84+.18*ply)*(.90+.14*fz)*(.95+.10*id)*(.95+.08*fl); r=.0;` },
  carpet: { t: [0.2, 0.2], s: [512, 512], a: 2.6, g: `
    vec2 p=u*vec2(44.,40.); p.y+=.5*mod(floor(p.x),2.); p+=.22*(vec2(vn(u*40.,vec2(40.)),vn(u*40.+9.,vec2(40.)))-.5); vec2 i=vec2(mod(floor(p.x),44.),mod(floor(p.y),40.)),f=fract(p)-.5; float k=h1(i),q=length(f*vec2(1.02,.92)); float d=sqrt(max(0.,1.-q*q*3.4)); float tw=sin((f.x*1.4+f.y)*17.+k*6.),fz=vn(u*200.,vec2(200.)),n=fbm(u*4.,vec2(4.)); h=d*(.75+.25*k)+.05*tw*d+.06*fz; c=vec3(.60+.40*d)*(.92+.14*k)*(.94+.03*tw+.05*(fz-.5))*(.96+.08*n);` },
  pile: { t: [0.2, 0.2], s: [1024, 1024], a: 5, g: `
    vec2 wp=(vec2(gn(u*9.,vec2(9.)),gn(u*9.+4.,vec2(9.)))-.5)*2.4; vec4 v=vor(u*26.+wp,vec2(26.),.9); float cl=1.-smoothstep(.05,.62,v.x); vec4 s=vor(u*118.+wp*3.+v.z*4.,vec2(118.),.95); float st=1.-smoothstep(.02,.52,s.x),fz=vn(u*300.,vec2(300.)),l=fbm(u*4.+3.,vec2(4.)); h=(.34+.40*cl)*(.45+.55*st)*(.74+.42*s.z)+.10*fz*st+.12*l; c=vec3(.585+.40*h+.08*cl)*(.93+.11*s.w)*(.95+.06*v.z)*(.95+.08*l);` },
  shag: { t: [0.36, 0.36], s: [1024, 1024], a: 9, g: `
    float dr=6.2831*fbm(u*3.,vec2(3.)); vec4 B=vec4(0.); float H=0.,T=.5; for(int l=0;l<4;l++){ float s=l==0?17.:l==1?23.:l==2?29.:37.; vec4 q=strand(u*s+float(l)*.31,vec2(s),.86,.13,2.4,dr+float(l)*1.1,4.2,1.); float z=q.x>0.?.16+.13*float(3-l)+.24*q.x+.20*q.z+.10*q.w:0.; if(z>H){H=z;T=q.y;B=q;} } float fz=vn(u*260.,vec2(260.)),fl=vn(vec2(B.w*3.+T*40.,B.x*5.+T*90.),vec2(997.)); h=max(H,.06)+.05*(fl-.5)*B.x+.03*fz; c=vec3(.54+.56*smoothstep(.1,.95,h))*(.90+.17*T)*(.93+.10*fl)*(.96+.06*fz);` },
  sherpa: { t: [0.26, 0.26], s: [768, 768], a: 6, g: `
    vec2 wp=(vec2(gn(u*13.,vec2(13.)),gn(u*13.+4.,vec2(13.)))-.5)*1.6; vec4 v=vor(u*24.+wp,vec2(24.),.95); float dm=sqrt(max(0.,1.-pow(v.x/.74,2.))); vec2 q=u*24.+wp; float a=gn(q*2.25+v.z*9.,vec2(54.)),b=gn(q*4.75+v.w*7.,vec2(114.)); float cu=1.-abs(a*2.-1.)*1.7,cu2=1.-abs(b*2.-1.)*1.7; h=dm*.62+.24*cu*dm+.12*cu2; float e=smoothstep(0.,.16,v.y); c=vec3(.63+.42*h)*(.80+.20*e)*(.95+.08*v.z); h=clamp(h,0.,1.);` },
  plaster: { t: [2.4, 2.4], s: [1024, 1024], a: 26, g: `
    float n=fbm(u*5.,vec2(5.)),m=fbm(u*vec2(17.,11.)+3.,vec2(17.,11.)),k=vn(u*420.,vec2(420.)),q=vn(u*190.+7.,vec2(190.)); vec4 s=strand(u*7.+.2,vec2(7.),.9,.34,.8,.6,1.7,.9); float sw=s.x>0.?s.x*.5+.25*s.z:0.; h=.52*n+.26*m+.055*sw+.007*k+.008*q; c=vec3(.955+.06*n+.035*m+.012*sw+.018*(k-.5)); c*=mix(vec3(1.),vec3(1.008,1.,.986),m); r=.06*(m-.5)-.05*sw;` },
  trowel: { t: [2.0, 2.0], s: [768, 768], a: 16, g: `
    float W=1e-4,H=0.,S=0.,E=0.; vec2 wp=(vec2(gn(u*7.,vec2(7.)),gn(u*7.+3.,vec2(7.)))-.5)*.5; for(int l=0;l<2;l++){ float s=l==0?6.:12.; vec2 p=u*vec2(floor(s*.67+.5),s)+float(l)*.43+wp,n=floor(p),f=fract(p); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),id=mod(n+g,vec2(floor(s*.67+.5),s))+float(l)*31.; vec3 k=h3(id+.5),j=h3(id+77.); vec2 d=rot(k.z*2.6-.6)*(f-g-.5-(k.xy-.5)*.7); d.y+=.45*d.x*d.x*(j.x-.4); float q=length(d*vec2(1.02,1.55+.8*j.y)); if(q<1.){ float w=smoothstep(1.,.80,q)*exp((j.z+float(l)*.3)*11.); W+=w; H+=w*(.5+.42*(j.x-.5)+.38*d.y*(j.y>.5?1.:-1.)); S+=w*vn(vec2(d.x*2.5,d.y*40.)+j.xy*50.,vec2(997.)); E+=w*smoothstep(.70,.93,q)*step(0.,d.y); } } } H/=W; S/=W; E/=W;
    float k=vn(u*360.,vec2(360.)),n=fbm(u*4.,vec2(4.)); h=H*.70+.030*S+.05*E+.16*n+.006*k; c=vec3(.935+.07*H+.022*E+.035*(S-.5)+.04*(n-.5)+.014*(k-.5)); r=-.12*(S-.3)+.04*(n-.5);` },
  sand: { t: [0.6, 0.6], s: [1024, 1024], a: 1.5, g: `
    vec4 a=vor(u*230.,vec2(230.),.95),b=vor(u*104.+5.,vec2(104.),.95); float gr=1.-smoothstep(.1,.6,a.x),g2=(1.-smoothstep(.1,.42,b.x))*step(.62,b.z); float n=fbm(u*5.,vec2(5.)); vec4 s=strand(u*13.,vec2(13.),.62,.022,.9,-1.,0.,.62),s2=strand(u*21.+.4,vec2(21.),.5,.022,1.2,-1.,0.,.5); float st=max(s.x,s2.x*.8); h=.38*gr*(.5+.5*a.z)+.45*g2+.25*n+.30*st; c=vec3(.80+.18*gr*a.w+.16*g2*(b.w-.3)+.12*n)*(.95+.12*a.z); c=mix(c,vec3(1.34,1.25,1.02)*(.85+.3*max(s.y,s2.y)),st*.62); r=.0;` },
  concrete: { t: [2.6, 2.6], s: [1024, 1024], a: 9, g: `
    vec2 wp=(vec2(fbm(u*4.,vec2(4.)),fbm(u*4.+5.,vec2(4.)))-.5); float n=fbm(u*3.+wp*1.2,vec2(3.)),m=fbm(u*11.+wp*3.+4.,vec2(11.)),g=fbm(u*46.+2.,vec2(46.)),k=vn(u*480.,vec2(480.)); float cl=smoothstep(.36,.64,m),ed=1.-smoothstep(0.,.05,abs(m-.5));
    float ho=0.; for(int l=0;l<3;l++){ float s=l==0?23.:l==1?53.:97.; vec2 p=u*s+float(l)*.3; vec4 v=vor(p,vec2(s),1.); float rr=(l==0?.055:l==1?.07:.09)*(.4+1.1*v.w); float pd=smoothstep(.45,.75,gn(u*5.+float(l)*3.,vec2(5.))); ho=max(ho,(1.-smoothstep(rr*.55,rr,v.x))*step(l==0?.90:.82,v.z+pd*.20-.08)); }
    vec4 st=strand(u*6.,vec2(6.),.95,.30,.9,.3,2.4,.8); float tw=st.x>0.?(st.x-.4)*(st.z-.4):0.; float ck=gn(u*vec2(3.,2.)+wp*2.6+3.,vec2(3.,2.)); float cr=(1.-smoothstep(0.,.0028,abs(ck-.5)))*smoothstep(.62,.72,gn(u*4.+9.,vec2(4.)))*.8;
    c=vec3(.80+.30*n+.13*(m-.5)+.10*(g-.5)+.035*(k-.5)+.05*tw-.035*ed); c*=mix(vec3(1.012,1.,.982),vec3(.99,1.,1.014),cl); c*=(1.-.42*ho)*(1.-.30*cr); h=.42*n+.16*m+.07*g+.012*k-.34*ho-.10*cr+.03*tw; r=.16*(m-.5)-.16*tw+.10*(g-.5)+.12*ho;` },
  mortar: { t: [1.6, 1.6], s: [768, 768], a: 7, g: `
    float n=fbm(u*4.,vec2(4.)),m=fbm(u*vec2(12.,15.)+3.,vec2(12.,15.)),k=vn(u*400.,vec2(400.)),q=vn(u*190.+3.,vec2(190.)); vec4 a=strand(u*8.,vec2(8.),.94,.36,1.3,.2,3.,1.); float br=vn(vec2(a.w*2.,a.x*9.+a.y*40.),vec2(997.)); vec4 v=vor(u*88.,vec2(88.),1.); float pit=(1.-smoothstep(.05,.18,v.x))*step(.80,v.z);
    c=vec3(.82+.26*n+.12*(m-.5)+.10*(k-.5)+.08*(q-.5)+.06*(br-.5))*(1.-.30*pit); h=.40*n+.20*m+.08*k+.07*q+.06*br*step(.01,a.x)-.28*pit; r=.06*(m-.5);` },
  marble: { t: [1.7, 1.7], s: [1024, 1024], a: 0.6, g: `
    vec2 w1=vec2(fbm(u*3.+1.,vec2(3.)),fbm(u*3.+7.,vec2(3.)))-.5,w2=vec2(fbm(u*9.+2.,vec2(9.)),fbm(u*9.+9.,vec2(9.)))-.5; vec2 q=u+w1*.20+w2*.035; vec2 A=vec2(q.x*2.+q.y*3.,q.y-q.x),B=vec2(q.x*3.+q.y*2.,q.y-q.x*2.),C=vec2(q.x*2.-q.y*3.,q.x+q.y);
    float b0=abs(gs(A,vec4(2.,3.,-1.,1.),3.)-.5),b1=abs(gs(B*vec2(2.,1.),vec4(6.,4.,-2.,1.),11.)-.5),b2=abs(gs(A*vec2(4.,3.)+w2*1.5,vec4(8.,12.,-3.,3.),21.)-.5),b3=abs(gs(C*vec2(3.,2.)+w1,vec4(6.,-9.,2.,2.),5.)-.5); float md=smoothstep(.36,.62,fbm(u*4.+15.,vec2(4.))),m2=smoothstep(.40,.64,fbm(u*5.+25.,vec2(5.))),m3=smoothstep(.52,.70,fbm(u*4.+35.,vec2(4.)));
    float v0=exp(-b0*120.)*(.25+.75*md),hl=exp(-b0*13.)*(.25+.75*md),v1=exp(-b1*150.)*m2,hh=exp(-b1*24.)*m2,v2=exp(-b2*170.)*(1.-md)*.6,v3=exp(-b3*190.)*m3; float cl=(gs(A,vec4(2.,3.,-1.,1.),31.)*.5+gs(A*2.,vec4(4.,6.,-2.,2.),47.)*.25+gs(A*4.,vec4(8.,12.,-4.,4.),63.)*.125+gs(A*8.,vec4(16.,24.,-8.,8.),79.)*.0625)/.94,k=vn(u*330.,vec2(330.));
    c=vec3(1.06); c-=vec3(.30,.29,.265)*hl*.78; c-=vec3(.16,.155,.14)*hh*.8; c-=vec3(.15,.145,.13)*smoothstep(.42,.78,cl); c=mix(c,vec3(.36,.35,.35),v0*.78); c=mix(c,vec3(.52,.48,.43),v1*.62); c=mix(c,vec3(.70,.66,.60),v2); c=mix(c,vec3(.62,.55,.46),v3*.6); c+=.012*(k-.5); h=.5-.3*v0; r=.08*v0+.05*v1+.04*(cl-.5);` },
  terrazzo: { t: [0.72, 0.72], s: [1024, 1024], a: 0.25, g: `
    float k0=vn(u*330.,vec2(330.)),n=fbm(u*5.,vec2(5.)); c=vec3(.99+.05*(k0-.5)+.04*(n-.5)); h=.5; for(int l=0;l<4;l++){ float s=l==0?62.:l==1?36.:l==2?21.:12.; vec2 q=u*s+float(l)*3.7+(vec2(gn(u*s*2.,vec2(s*2.)),gn(u*s*2.+5.,vec2(s*2.)))-.5)*.34; vec4 a=vor(q,vec2(s),1.); float pr=l==0?.46:l==1?.54:l==2?.66:.84; float e=smoothstep(0.,.035*s/17.,a.y-.045-.14*a.w)*step(pr,a.z); float k=fract(a.z*37.3+a.w*3.); vec3 ch=k<.26?vec3(.52,.49,.46):k<.44?vec3(1.24,1.22,1.18):k<.60?vec3(1.10,.76,.57):k<.74?vec3(.70,.77,.72):k<.88?vec3(.88,.77,.62):vec3(.34,.33,.34); ch*=.88+.22*vn(q*3.+a.z*30.,vec2(s*3.))+.05*(k0-.5); c=mix(c,ch,e); h=mix(h,.58,e); r=mix(r,-.05,e);} r+=.03*(k0-.5);` },
  ceramic: { t: [0.4, 0.4], s: [512, 512], a: 1.4, g: `
    float n=fbm(u*5.,vec2(5.)),g=vn(u*vec2(150.,190.),vec2(150.,190.)),rg=gn(vec2(u.x*2.,u.y*34.),vec2(2.,34.)); vec4 a=vor(u*44.,vec2(44.),1.),b=vor(u*96.+3.,vec2(96.),1.); float sp=(1.-smoothstep(.05+.10*a.w,.10+.16*a.w,a.x))*step(.74,a.z),s2=(1.-smoothstep(.07,.17,b.x))*step(.80,b.z); h=.34*n+.10*g+.34*rg-.10*sp; c=vec3(.93+.10*n+.05*(g-.5)+.06*(rg-.5)); c=mix(c,c*vec3(.50,.40,.32),sp*.75); c=mix(c,c*vec3(.66,.58,.50),s2*.6); r=.16*(n-.5)+.05*(g-.5)-.10*sp;` },
  glaze: { t: [0.36, 0.36], s: [512, 512], a: 1.2, g: `
    float n=fbm(u*vec2(4.,3.),vec2(4.,3.)),m=fbm(u*vec2(17.,10.)+3.,vec2(17.,10.)); float dr=fbm(vec2(u.x*22.,u.y*2.),vec2(22.,2.)); vec4 v=vor(u*13.+(vec2(m,n)-.5)*1.4,vec2(13.),1.),w=vor(u*70.,vec2(70.),1.); float ck=(1.-smoothstep(0.,.012,v.y))*.5,ph=(1.-smoothstep(.04,.10,w.x))*step(.90,w.z); float po=smoothstep(.25,.75,.55*n+.45*dr); h=.6*n+.3*dr+.12*m-.2*ph; c=mix(vec3(1.12,1.095,1.05),vec3(.82,.85,.88),po)*(.96+.08*m); c*=1.-.14*ck; c=mix(c,c*vec3(.55,.45,.38),ph); r=.03*(m-.5)+.05*ck;` },
  gloss: { t: [0.5, 0.5], s: [512, 512], a: 0.8, g: `
    float n=fbm(u*6.,vec2(6.)),m=gn(u*46.,vec2(46.)),k=fbm(u*vec2(9.,7.)+5.,vec2(9.,7.)); vec4 s=strand(u*9.,vec2(9.),.9,.010,.5,-1.,0.,.7),s2=strand(u*17.+.3,vec2(17.),.8,.012,.6,-1.,0.,.5); float sc=max(s.x*(1.-abs(s.w)),s2.x*.6); h=.5*n+.10*m; c=vec3(.985+.03*n); r=.16*(k-.45)+.10*(n-.5)+.10*sc;` },
  paint: { t: [0.5, 0.5], s: [512, 512], a: 0.9, g: `
    float n=fbm(u*5.,vec2(5.)),m=gn(u*vec2(90.,84.),vec2(90.,84.)),k=gn(u*vec2(46.,60.)+4.,vec2(46.,60.)),f=vn(u*240.,vec2(240.)); h=.30*n+.34*m+.26*k+.05*f; c=vec3(.965+.05*n+.03*(m-.5)); r=.10*(n-.5)-.08*(m-.5);` },
  brushed: { t: [0.36, 0.36], s: [512, 1024], a: 0.12, g: `
    float a=vn(vec2(u.x*3.,u.y*420.),vec2(3.,420.)),b=vn(vec2(u.x*11.,u.y*300.)+3.,vec2(11.,300.)),d=vn(vec2(u.x*2.,u.y*90.)+9.,vec2(2.,90.)),n=fbm(u*4.,vec2(4.)); float s=smoothstep(.78,.98,vn(vec2(u.x*5.,u.y*360.)+5.,vec2(5.,360.))); h=.45*a+.30*b+.25*d-.4*s; c=vec3(.90+.10*a+.08*b+.06*(d-.5)+.05*(n-.5)-.08*s); r=.10*(a-.5)+.08*(d-.5)+.10*(n-.5)+.06*s;` },
  rattan: { t: [0.144, 0.144], s: [768, 768], a: 4.2, snap: 4, g: `
    vec2 p=u*8.,i=floor(p),f=fract(p); float w=mod(i.x+i.y,2.); vec2 g=w>.5?f:f.yx; vec2 id=w>.5?vec2(i.y,1.):vec2(i.x,2.); float st=sin(3.14159*g.x); float y=g.y*3.,j=floor(y),fy=fract(y)-.5; float k=h1(vec2(id.x*3.+j,id.y)),q=1.-pow(abs(fy)/.47,2.); float tu=sqrt(max(0.,q)); float fb=vn(vec2((w>.5?p.x:p.y)*5.,(w>.5?p.y:p.x)*42.),vec2(40.,336.)); float nd=smoothstep(.90,1.,vn(vec2((w>.5?p.x:p.y)*1.5+k*9.,id.x*3.+j),vec2(997.)));
    h=(.16+.56*st)*step(0.,q)+.28*tu*(.4+.6*st)+.03*fb+.04*nd; c=vec3(.30+.86*smoothstep(.1,.95,h))*(.82+.30*k)*(.90+.18*fb); c*=mix(vec3(1.),vec3(.74,.62,.50),nd*.6); c*=mix(vec3(.86,.78,.68),vec3(1.),smoothstep(.2,.6,h)); r=.16*(1.-tu)+.06*(fb-.5)-.05;` },
  cane: { t: [0.1, 0.1], s: [768, 768], a: 2.0, snap: 6, g: `
    vec2 p=u*6.,f=fract(p)-.5; float fb=vn(u*vec2(150.,150.),vec2(150.)); float H=0.,T=.5; 
    float a1=abs(abs(f.x)-.085),a2=abs(abs(f.y)-.085); float d1=abs(f.x-f.y),d2=abs(f.x+f.y); d1=min(d1,1.-d1)*.7071; d2=min(d2,1.-d2)*.7071;
    vec4 dd=vec4(a1/.058,a2/.058,d1/.062,d2/.062); vec4 z=vec4(.50+.10*cos(p.y*12.566),.50-.10*cos(p.x*12.566),.32,.38); for(int k=0;k<4;k++){ if(dd[k]<1.){ float q=z[k]+.34*sqrt(1.-dd[k]*dd[k]); if(q>H){H=q;T=h1(vec2(float(k)*7.+floor(k==0?p.x:p.y),float(k)));} } }
    h=H; float o=smoothstep(.0,.3,H); c=mix(vec3(.15,.12,.09),vec3(.62+.56*H)*(.86+.22*T)*(.92+.14*fb),o); r=mix(.4,.04*(fb-.5),o);` },
  leaf: { t: [1, 1], s: [512, 512], a: 26, g: `
    float x=abs(u.y-.5)*2.,sd=step(.5,u.y); float w=(fbm(u*vec2(5.,5.),vec2(5.))-.5); float k=u.x*10.-x*3.4-x*x*1.1+sd*.5+w*.35; float fk=abs(fract(k)-.5)*2.; float ve=smoothstep(.80,.99,fk)*(1.-x*.75); float mid=1.-smoothstep(.0,.055*(1.15-u.x*.6),x); vec4 v=vor(vec2(u.x*46.,u.y*30.)+w*2.,vec2(46.,30.),.95); float nt=1.-smoothstep(0.,.07,v.y); float n=fbm(u*vec2(7.,7.)+3.,vec2(7.)); float puf=sin(3.14159*fract(k+.5));
    c=vec3(.84+.22*n)*(.95+.10*v.z); c=mix(c,c*vec3(1.28,1.30,1.10),ve*.55+nt*.12); c=mix(c,vec3(1.36,1.42,1.18),mid*.72); c*=mix(vec3(1.),vec3(1.10,.96,.72),smoothstep(.90,1.,x)*.5); h=.42-.30*mid-.16*ve+.30*puf*(1.-x*.5)-.03*nt; r=.12*(n-.5)+.08*ve+.10*mid;` },
  tatamiT: { t: [0.21, 0.21], s: [768, 768], a: 1.3, snap: 7, snapY: 2, g: `
    vec2 p=vec2(u.x*14.,u.y*104.); float ry=floor(p.y),fy=fract(p.y)-.5; float o=mod(ry,2.)*.5; float fx=fract(p.x+o),k=h1(vec2(ry,3.)),j=h1(vec2(ry,floor(p.x+o))); float tu=sqrt(max(0.,1.-pow(abs(fy)/.50,2.))); float hu=pow(sin(3.14159*fx),.55); float fb=vn(vec2(u.x*70.,p.y*3.),vec2(70.,312.)),n=fbm(u*4.,vec2(4.));
    h=(.12+.70*hu)*(.35+.65*tu)+.05*fb; c=vec3(.46+.66*h)*(.84+.26*k)*(.95+.08*j)*(.93+.12*fb)*(.95+.10*n); c*=mix(vec3(1.05,1.,.86),vec3(.95,1.02,.94),k); r=.10*(1.-h)-.05;` },
  paper: { t: [0.36, 0.36], s: [512, 512], a: 0.6, g: `
    float n=fbm(u*9.,vec2(9.)),k=vn(u*250.,vec2(250.)),m=fbm(u*44.,vec2(44.)); vec4 a=strand(u*15.,vec2(15.),.8,.028,1.4,-1.,0.,.8),b=strand(u*24.+.5,vec2(24.),.75,.03,1.5,-1.,0.,.8); float f=max(a.x*.8,b.x*.6); h=.35*n+.35*m+.12*k+.16*f; c=vec3(.955+.05*n+.03*(m-.5)+.02*(k-.5)+.022*f); r=.04*(m-.5);` },
  washi: { t: [0.9, 0.9], s: [768, 768], a: 0.9, g: `
    float n=fbm(u*6.,vec2(6.)),m=fbm(u*60.,vec2(60.)),k=vn(u*400.,vec2(400.)); float F=0.,D=0.; for(int l=0;l<4;l++){ float s=l==0?9.:l==1?14.:l==2?21.:30.; vec4 q=strand(u*s+float(l)*.27,vec2(s),.95,.012+.004*float(l),2.2,-1.,0.,.9); F=max(F,q.x*(.95-.13*float(l))); D=max(D,q.x*step(.93,q.y)); } h=.30*n+.25*m+.45*F; c=vec3(.93+.05*n+.04*(m-.5)+.02*(k-.5)+.085*F); c=mix(c,vec3(.70,.60,.46),D*.35); r=-.10*F;` },
  bark: { t: [0.24, 0.24], s: [512, 512], a: 5.5, g: `
    vec2 wp=(vec2(fbm(u*5.,vec2(5.)),fbm(u*5.+3.,vec2(5.)))-.5); vec4 v=vor(vec2(u.x*7.,u.y*18.)+wp*3.,vec2(7.,18.),1.); float e=1.-exp(-v.y*6.),n=fbm(u*vec2(8.,30.)+4.,vec2(8.,30.)),f=vn(vec2(u.x*50.,u.y*150.),vec2(50.,150.)); vec4 b=vor(u*20.,vec2(20.),1.); float lc=smoothstep(.58,.72,fbm(u*5.+9.,vec2(5.))); h=.62*e*(.7+.3*v.z)+.24*n+.10*f; c=vec3(.42+.62*e)*(.80+.26*n+.10*f)*(.88+.22*v.z); c=mix(c,c*vec3(1.22,1.28,1.14)+.05,lc*.5*b.z); r=.05;` },
  soil: { t: [0.16, 0.16], s: [512, 512], a: 5, g: `
    float H=0.,T=0.; for(int l=0;l<3;l++){ float s=l==0?12.:l==1?21.:40.; vec4 v=vor(u*s+float(l)*.4+(vec2(gn(u*s*2.,vec2(s*2.)),gn(u*s*2.+7.,vec2(s*2.)))-.5)*.5,vec2(s),1.); float d=sqrt(max(0.,1.-pow(v.x/.62,2.)))*step(l==0?.55:l==1?.35:0.,v.z)*(l==0?1.:l==1?.72:.42); if(d>H){H=d;T=v.w;} } float k=vn(u*170.,vec2(170.)); vec4 s=strand(u*9.,vec2(9.),.8,.035,1.,-1.,0.,.35); h=H*.8+.14*k; c=vec3(.42+.62*H)*(.75+.45*T)*(.85+.25*k); c=mix(c,vec3(1.7,1.4,1.05),s.x*.5); h+=.2*s.x; r=.0;` },
  corkT: { t: [0.42, 0.42], s: [768, 768], a: 0.8, g: `
    vec2 wp=(vec2(gn(u*60.,vec2(60.)),gn(u*60.+7.,vec2(60.)))-.5)*.7; vec4 a=vor(u*74.+wp,vec2(74.),1.),b=vor(u*30.+wp*.7+3.,vec2(30.),1.); float ea=smoothstep(0.,.09,a.y),eb=smoothstep(.02,.06,b.y-.10*b.w)*step(.52,b.z); float n=fbm(u*4.,vec2(4.)),k=vn(u*260.,vec2(260.)); vec3 ca=mix(vec3(.72,.62,.50),vec3(1.20,1.14,1.02),a.z)*(.80+.20*ea); vec3 cb=mix(vec3(.80,.70,.58),vec3(1.24,1.17,1.04),b.w)*(.92+.12*k); c=mix(ca,cb,eb); float dk=step(.90,a.w)*ea; c=mix(c,vec3(.36,.27,.20),dk*.8*(1.-eb)); c*=(.93+.12*n)*(.95+.10*k); h=.45*ea+.25*a.z+.2*eb+.12*k-.25*dk; r=.08*(a.z-.5);` },
  brickface: { t: [0.7, 0.7], s: [768, 768], a: 5, g: `
    float n=fbm(u*6.,vec2(6.)),m=fbm(u*26.+3.,vec2(26.)),k=vn(u*300.,vec2(300.)),dg=vn(vec2(u.x*9.,u.y*70.)+(n-.5)*4.,vec2(9.,70.)); vec4 v=vor(u*46.+(m-.5)*2.,vec2(46.),1.),w=vor(u*90.,vec2(90.),1.); float pit=(1.-smoothstep(.08,.26,v.x))*step(.76,v.z),gr=(1.-smoothstep(.1,.3,w.x))*step(.84,w.z); float bu=smoothstep(.54,.72,fbm(u*5.+8.,vec2(5.))); c=vec3(.80+.26*n+.20*(m-.5)+.14*(k-.5)+.10*(dg-.5))*(1.-.42*pit); c*=mix(vec3(1.),vec3(.60,.56,.60),bu*.55); c=mix(c,vec3(1.38,1.32,1.22),gr*.35); h=.34*n+.30*m+.10*k+.12*dg-.40*pit+.15*gr; r=.03;` },
  stone: { t: [1.2, 1.2], s: [1024, 1024], a: 14, g: `
    vec2 wp=(vec2(fbm(u*5.,vec2(5.)),fbm(u*5.+3.,vec2(5.)))-.5); float n=fbm(u*4.+wp,vec2(4.)),m=fbm(u*15.+wp*3.+2.,vec2(15.)),g=fbm(u*60.+5.,vec2(60.)),k=vn(u*420.,vec2(420.)); float cl=abs(fbm(u*vec2(6.,7.)+wp*2.+9.,vec2(6.,7.))-.5); float st=exp(-cl*26.); vec4 v=vor(u*150.,vec2(150.),1.); c=vec3(.78+.30*n+.22*(m-.5)+.16*(g-.5)+.10*(k-.5)); c*=mix(vec3(1.04,1.,.94),vec3(.95,1.,1.05),m); c*=1.-.20*st; c+=(v.z>.88?.16:v.z<.16?-.14:0.)*(1.-smoothstep(.2,.5,v.x)); h=.45*n+.30*m+.12*g+.03*k-.14*st; r=.10*(m-.5)-.06*st;` },
};

// ---- 床と壁の割り付け。板やタイル1枚ごとに質感の別の場所を貼るので、同じ柄の繰り返しが出ない ----
// id:1枚ごとの番号 q:その中の位置(xが木目方向) e:縁までの距離 g:近い縁の向き d:木目の向き s:特別な所(畳の縁・穴・市松)
const LAYS = {
  plank: `float W=uLA.x,L=uLA.y,ry=floor(p.y/W),fy=p.y/W-ry; if(uLA.w>0.){ float j0=(m_h1(HM(vec2(3.,ry)))-.5)*uLA.w,j1=(m_h1(HM(vec2(3.,ry+1.)))-.5)*uLA.w; if(fy<j0){ ry-=1.; fy+=1.; j1=j0; j0=(m_h1(HM(vec2(3.,ry)))-.5)*uLA.w; } else if(fy>1.+j1){ ry+=1.; fy-=1.; j0=j1; j1=(m_h1(HM(vec2(3.,ry+1.)))-.5)*uLA.w; } e=min(fy-j0,1.+j1-fy)*W; g=fy-j0<1.+j1-fy?vec2(0.,-1.):vec2(0.,1.); fy-=j0; } else { e=min(fy,1.-fy)*W; g=vec2(0.,fy<.5?-1.:1.); }
    float ro=m_h1(HM(vec2(11.,ry))),x=p.x/L+ro,c=floor(x),J0=c+uLA.z*(m_h1(HM(vec2(c,ry)))-.5),J1=c+1.+uLA.z*(m_h1(HM(vec2(c+1.,ry)))-.5); if(x<J0){ J1=J0; c-=1.; J0=c+uLA.z*(m_h1(HM(vec2(c,ry)))-.5); } else if(x>J1){ J0=J1; c+=1.; J1=c+1.+uLA.z*(m_h1(HM(vec2(c+1.,ry)))-.5); } float ex=min(x-J0,J1-x)*L; if(ex<e){ e=ex; g=vec2(x-J0<J1-x?-1.:1.,0.); } id=HM(vec2(c,ry)); q=vec2((x-J0)*L,fy*W); s=ex;`,
  herring: `float W=uLA.x,n=uLA.y; vec2 k=p/W,i=floor(k); float m=mod(i.x-i.y,2.*n); bool H=m<n; vec2 b=H?vec2(i.x-m,i.y):vec2(i.x,i.y-(2.*n-1.-m)); vec2 l=k-b; float ex,ey; if(H){ q=l*W; d=vec2(1.,0.); } else { q=vec2(l.y,l.x)*W; d=vec2(0.,1.); } ex=min(q.x,n*W-q.x); ey=min(q.y,W-q.y); vec2 ax=vec2(q.x<n*W*.5?-1.:1.,0.),ay=vec2(0.,q.y<W*.5?-1.:1.); vec2 a=ex<ey?ax:ay; g=H?a:a.yx; e=min(ex,ey); id=HM(b)+(H?0.:131.); if(!H) q.y=-q.y;`,
  chevron: `float C=uLA.x,W=uLA.y,an=uLA.z,cx=floor(p.x/C),fx=p.x-cx*C,sg=mod(cx,2.)<.5?1.:-1.,ta=tan(an),ca=cos(an),y=(p.y-sg*(fx-C*.5)*ta)/(W/ca),ry=floor(y),fy=y-ry; float ex=min(fx,C-fx),ey=min(fy,1.-fy)*W; d=vec2(ca,sg*sin(an)); vec2 nn=vec2(-d.y,d.x); e=min(ex,ey); g=ex<ey?vec2(fx<C*.5?-1.:1.,0.):nn*(fy<.5?-1.:1.); q=vec2(fx/ca,fy*W); id=HM(vec2(cx,ry));`,
  parquet: `float S=uLA.x,n=uLA.y; vec2 c=floor(p/S),f=p-c*S; bool H=mod(c.x+c.y,2.)<.5; vec2 l=H?f:f.yx; float k=floor(l.y/S*n),fy=l.y-k*S/n; float ey=min(fy,S/n-fy),ex=min(l.x,S-l.x); e=min(ex,ey); vec2 a=ex<ey?vec2(l.x<S*.5?-1.:1.,0.):vec2(0.,fy<S/n*.5?-1.:1.); g=H?a:a.yx; d=H?vec2(1.,0.):vec2(0.,1.); q=vec2(l.x,H?fy:-fy); id=HM(c)*vec2(1.,7.)+vec2(k*17.,k*3.);`,
  grid: `vec2 S=uLA.xy; float ry=floor(p.y/S.y),x=p.x/S.x+ry*uLA.z,cx=floor(x); vec2 f=vec2(x-cx,p.y/S.y-ry)*S; float ex=min(f.x,S.x-f.x),ey=min(f.y,S.y-f.y); e=min(ex,ey); g=ex<ey?vec2(f.x<S.x*.5?-1.:1.,0.):vec2(0.,f.y<S.y*.5?-1.:1.); if(uLA.w>0.){ float R=uLA.w; vec2 z=max(vec2(R)-vec2(ex,ey),0.); if(z.x>0.&&z.y>0.){ float dd=length(z); e=R-dd; g=normalize(z*sign(f-S*.5)+1e-6); } } id=HM(vec2(cx,ry)); q=f; s=mod(cx+ry,2.);`,
  hex: `float R=uLA.x; vec2 S=vec2(1.7320508,1.)*R,a=mod(p,S)-S*.5,b=mod(p-S*.5,S)-S*.5; vec2 l=dot(a,a)<dot(b,b)?a:b; vec2 c=p-l; vec2 al=abs(l); float d0=al.y,d1=dot(al,vec2(.8660254,.5)); e=R*.5-max(d0,d1); g=(d0>d1?vec2(0.,1.):vec2(.8660254,.5))*sign(l+1e-7); id=HM(floor(c/(S*.5)+.5)); q=l+R; s=m_h1(id);`,
  scale: `float R=uLA.x; e=-1.; float sj=floor(p.y/R)-1.; float nb=9.; vec2 nc=vec2(0.); for(int k=0;k<4;k++){ float j=sj+float(k); float of=mod(j,2.)*R; float i=floor((p.x-of)/(2.*R)); vec2 c=vec2((i+.5)*2.*R+of,(j+1.)*R); vec2 v=p-c; float l=length(v); if(l<R){ float a=R-l; e=a; g=v/max(l,1e-5); if(nb<a){ e=nb; g=-normalize(p-nc); } id=HM(vec2(i,j)); q=v+R; s=m_h1(id); break; } else if(l-R<nb){ nb=l-R; nc=c; } }`,
  stone: `float S=uLA.x; vec2 k=p/S,n=floor(k),f=k-n,mg=vec2(0.),mr=vec2(0.); float md=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 a=vec2(x,y),r=a+.5+uLA.y*(m_h2(HM(n+a))-.5)-f; float l=dot(r,r); if(l<md){ md=l; mr=r; mg=a; } } float b=9.,b2=9.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 a=mg+vec2(x,y),r=a+.5+uLA.y*(m_h2(HM(n+a))-.5)-f,w=r-mr; if(dot(w,w)<1e-5) continue; w=normalize(w); float l=dot(.5*(mr+r),w); if(l<b){ b2=b; b=l; g=w; } else b2=min(b2,l); } float sm=.16; b-=max(sm-abs(b2-b),0.)*max(sm-abs(b2-b),0.)/(4.*sm)*1.3; e=b*S; id=HM(n+mg); q=-mr*S; float an=m_h1(id+5.)*6.28; q=mat2(cos(an),-sin(an),sin(an),cos(an))*q;`,
  tatami: `float U=uLA.x; if(uLA.y>.5){ vec2 c=floor(p/U),f=p-c*U; bool H=mod(c.x+c.y,2.)<.5; float ex=min(f.x,U-f.x),ey=min(f.y,U-f.y); e=min(ex,ey); g=ex<ey?vec2(f.x<U*.5?-1.:1.,0.):vec2(0.,f.y<U*.5?-1.:1.); d=H?vec2(1.,0.):vec2(0.,1.); q=H?f:vec2(f.y,-f.x); id=HM(c); } else { vec2 c=floor(p/(3.*U)),k=p-c*3.*U,o,z; vec2 i=floor(k/U); bool H=true; if(i.y<.5&&i.x<1.5){ o=vec2(0.); z=vec2(2.,1.); } else if(i.x>1.5&&i.y<1.5){ o=vec2(2.,0.); z=vec2(1.,2.); H=false; } else if(i.y>1.5&&i.x>.5){ o=vec2(1.,2.); z=vec2(2.,1.); } else if(i.x<.5){ o=vec2(0.,1.); z=vec2(1.,2.); H=false; } else { o=vec2(1.); z=vec2(1.); } vec2 f=k-o*U; z*=U; float ex=min(f.x,z.x-f.x),ey=min(f.y,z.y-f.y); e=min(ex,ey); g=ex<ey?vec2(f.x<z.x*.5?-1.:1.,0.):vec2(0.,f.y<z.y*.5?-1.:1.); d=H?vec2(0.,1.):vec2(1.,0.); q=H?vec2(f.y,-f.x):f; id=HM(c)*3.+o; s=H?ey:ex; }`,
  form: `vec2 S=uLA.xy; vec2 c=floor(p/S),f=p-c*S; float ex=min(f.x,S.x-f.x),ey=min(f.y,S.y-f.y); e=min(ex,ey); g=ex<ey?vec2(f.x<S.x*.5?-1.:1.,0.):vec2(0.,f.y<S.y*.5?-1.:1.); id=HM(c); q=f; vec2 hs=S/uLA.zw,hc=(floor(f/hs)+.5)*hs; s=length(f-hc);`,
};
const LAYID = Object.fromEntries(Object.keys(LAYS).map((k, i) => [k, i + 1]));
// 材質側でも焼き込み側でも同じ式を使う（画面と書き出しの見た目をそろえる）
export const SURF_PARS = `
uniform vec2 uT,uSnap,uLP,uPatT; uniform vec3 uGrC,uCk; uniform vec4 uLA,uLB,uLC,uMv,uWear; uniform float uVs;
float m_h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);}
vec2 m_h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy);}
vec3 m_h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx);}
float m_vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(m_h1(i),m_h1(i+vec2(1.,0.)),f.x),mix(m_h1(i+vec2(0.,1.)),m_h1(i+1.),f.x),f.y);}
#define HM(v) mod(v,uLP)
#ifdef LAY
void m_lay(vec2 p, out vec2 id, out vec2 q, out float e, out vec2 g, out vec2 d, out float s){ id=vec2(0.); q=p; e=1.; g=vec2(0.); d=vec2(1.,0.); s=0.;
${Object.entries(LAYS).map(([k, v]) => `#if LAY==${LAYID[k]}\n${v}\n#endif`).join('\n')}
}
#endif
`;
// 入力：P0(m) dX dY、diffuseColor(地の色)。出力：diffuseColor sN(凹凸) sG(縁の傾き) sR(つや差) sV(遠目で失われる凹凸の量) sGr(目地)
export const SURF = `
float fp=sqrt(max(dot(dX,dX),dot(dY,dY)))+1e-6; vec3 sN=vec3(0.,0.,1.); vec2 sG=vec2(0.); float sR=0.,sV=0.,sGr=0.,sH=.5; vec3 sBase=diffuseColor.rgb; vec2 sD=vec2(1.,0.); float sFl=1.; vec4 sT;
#ifdef LAY
 vec2 l_id,l_q,l_g,l_d; float l_e,l_s; 
#ifdef TURN
 m_lay(vec2(P0.y,-P0.x),l_id,l_q,l_e,l_g,l_d,l_s); l_g=vec2(-l_g.y,l_g.x); l_d=vec2(-l_d.y,l_d.x);
#else
 m_lay(P0,l_id,l_q,l_e,l_g,l_d,l_s);
#endif
 vec3 l_r=m_h3(l_id+2.3),l_k=m_h3(l_id+71.7); sD=l_d; sFl=l_k.x<.5?-1.:1.; vec2 pd=vec2(-l_d.y,l_d.x);
 vec2 T0=vec2(l_q.x,l_q.y*sFl)*uT+l_r.yz*vec2(7.31,5.17)+l_k.yz; vec2 tx=vec2(dot(dX,l_d),dot(dX,pd)*sFl)*uT,ty=vec2(dot(dY,l_d),dot(dY,pd)*sFl)*uT;
#else
 vec2 T0=P0*uT,tx=dX*uT,ty=dY*uT;
#endif
#ifdef VAR
 // 同じ模様の繰り返しを隠す：場所ごとに別の位置を貼り、境目をなじませる
 float vk=m_vn(P0*uVs)*7.+m_vn(P0*uVs*2.3+9.)*2.,vi=floor(vk),vf=vk-vi; vec2 o1=m_h2(vec2(vi,3.)),o2=m_h2(vec2(vi+1.,3.));
#ifdef SNAP
 o1=floor(o1*uSnap)/uSnap; o2=floor(o2*uSnap)/uSnap;
#endif
 vec4 ta=textureGrad(map,T0+o1,tx,ty),tb=textureGrad(map,T0+o2,tx,ty),na=textureGrad(normalMap,T0+o1,tx,ty),nb=textureGrad(normalMap,T0+o2,tx,ty); float vw=smoothstep(.22,.78,vf+(tb.g-ta.g)*.5); sT=mix(ta,tb,vw); vec4 nn=mix(na,nb,vw);
#else
 sT=textureGrad(map,T0,tx,ty); vec4 nn=textureGrad(normalMap,T0,tx,ty);
#endif
 sN=nn.xyz*2.-1.; sH=nn.a; float nl=clamp(length(sN),.3,1.); sV=clamp((1.-nl)/nl-.006,0.,1.); sN.y*=sFl;
#ifdef DEEP
 { vec4 dp=textureLod(map,T0-dV*uT*.016,2.6); sT.rgb=mix(sT.rgb,min(sT.rgb,dp.rgb*1.04),.55); }
#endif
 vec3 sC=sT.rgb*2.; sR+=sT.a-.5;
 { float a=m_vn(P0*uMv.z)*.6+m_vn(P0*uMv.z*2.7+5.)*.4,b=m_vn(P0*uMv.z*1.7+31.)*.6+m_vn(P0*uMv.z*5.1+3.)*.4; sC*=1.+uMv.x*(a-.5)*2.; sR+=uMv.y*(b-.5)*2.; }
 #ifdef FLATC
 sC=mix(sC,vec3(1.),FLATC);
#endif
#ifdef DEEP
 { float lm=dot(diffuseColor.rgb,vec3(.3,.5,.2)),dk=smoothstep(.16,.04,lm); vec3 a_=diffuseColor.rgb*sC,b_=diffuseColor.rgb*(.86+.14*sC)+pow(max(vec3(1.02)-sC,0.)*1.5,vec3(1.8))*.4; diffuseColor.rgb=mix(a_,b_,dk); }
#else
 diffuseColor.rgb*=sC;
#endif
#ifdef LAY
 { // 1枚ごとの色・つや・傾きの差、面取り、目地
#ifdef CHAT
  // 木：濃い板が時々まじる。色みの幅も広く、木目の濃さも1枚ずつ変える
  float tn=1.+uLB.x*(l_r.x*.9-.45-1.9*(pow(1.-l_r.x,5.)-.1667)); vec3 hu=mix(vec3(1.),mix(vec3(1.07,.985,.87),vec3(.90,1.,1.16),l_r.z),uLB.y); diffuseColor.rgb*=pow(max(sC,.05),vec3(l_k.y*.8-.3));
#else
  float tn=1.+uLB.x*(l_r.x-.5)*2.; vec3 hu=mix(vec3(1.),mix(vec3(1.05,.99,.93),vec3(.96,1.,1.05),l_r.z),uLB.y);
#endif
  sR+=uLB.z*(l_r.y-.5)*2.; sG+=(l_k.yz-.5)*uLB.w; diffuseColor.rgb*=tn*hu;
  float gw=uLC.x*.5,bw=uLC.y,cv=clamp((clamp(l_e+fp*.6,-gw,gw)-clamp(l_e-fp*.6,-gw,gw))/(fp*1.2),0.,1.); if(l_e<gw&&fp<gw) cv=max(cv,smoothstep(gw+fp*.5,gw-fp*.5,l_e)); float bv=1.-smoothstep(gw,gw+bw,l_e); bv*=bw/(bw+fp*.7); sGr=cv;
#if LAY==${LAYID.tatami}
  { float hw=.030,hb=uLA.y>.5?0.:smoothstep(hw+fp*.6,hw-fp*.6,l_s)*step(.001,l_s+1.); if(hb>0.){ float wv=.86+.14*sin(l_q.x*1400.)*smoothstep(.003,.001,fp); vec3 hc=uGrC*wv; diffuseColor.rgb=mix(diffuseColor.rgb,hc,hb); sN=mix(sN,vec3(0.,0.,1.),hb*.8); sR=mix(sR,-.05,hb); sG+=l_g*.35*hb*smoothstep(hw,hw*.6,l_s)*0.; } }
  vec3 gc=sBase*.22;
#elif LAY==${LAYID.form}
  { float hr=.0135,hc=smoothstep(hr+fp*.6,hr-fp*.6,l_s),rm=smoothstep(hr+.004+fp,hr,l_s)-hc; float tk=m_h1(floor(P0/(uLA.xy/uLA.zw))+7.); diffuseColor.rgb*=1.-hc*(.30+.38*tk)-.10*clamp(rm,0.,1.); sG+=normalize(fract(P0/(uLA.xy/uLA.zw))-.5+1e-5)*(-1.1)*smoothstep(hr*.62,hr,l_s)*hc*(.004/(.004+fp)); float st=smoothstep(.0,.35,l_e)*.0; diffuseColor.rgb*=1.-.10*exp(-l_e*38.)*(.4+.6*l_r.y)+st; float dr=smoothstep(.55,.9,m_vn(vec2(P0.x*14.,P0.y*.9)))*.05; diffuseColor.rgb*=1.-dr; }
  vec3 gc=sBase*.42;
#elif LAY==${LAYID.plank}
#ifdef NAIL
  { float L=uLA.y; vec2 nq=vec2(min(l_s,1.)-.028,abs(l_e-.032)); float nd=length(vec2(nq.x,l_e>.05?9.:nq.y)); float hn=smoothstep(.0036+fp*.5,.0030-fp*.5,nd)*step(l_e,.06); diffuseColor.rgb*=1.-.72*hn; float gy=smoothstep(.40,.75,m_vn(P0*vec2(1.7,6.)+l_id)); float lu=dot(diffuseColor.rgb,vec3(.3,.5,.2)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lu)*vec3(1.06,1.02,.95),gy*.42); diffuseColor.rgb*=1.-.30*smoothstep(.62,.86,m_vn(P0*vec2(3.1,11.)+9.))*l_r.y; }
#endif
  vec3 gc=uGrC.r<-1.?mix(vec3(.60,.585,.55),sBase*.40,smoothstep(.10,.34,dot(sBase,vec3(.3,.5,.2)))):uGrC.r<0.?sBase*-uGrC.r:uGrC;
#else
  vec3 gc=uGrC.r<-1.?mix(vec3(.60,.585,.55),sBase*.40,smoothstep(.10,.34,dot(sBase,vec3(.3,.5,.2)))):uGrC.r<0.?sBase*-uGrC.r:uGrC;
#endif
#ifdef CHK
  { float k=l_s>.5?1.:0.; vec3 dk=sBase*uCk*(.85+.15*sC)*tn+max(vec3(1.04)-sC,0.)*.16; diffuseColor.rgb=mix(diffuseColor.rgb,dk,k); }
#endif
  float oc=1.-uLC.w*exp(-max(l_e-gw,0.)/max(bw,.002)*1.1)*(bw/(bw+fp*.25)); diffuseColor.rgb*=mix(1.,oc,1.-cv); float gn_=.86+.28*m_h1(floor(P0*900.))*step(fp,.0015); diffuseColor.rgb=mix(diffuseColor.rgb,gc*gn_*(uGrC.r<0.&&uGrC.r>-1.?1.:.80+.30*sH),cv); sR=mix(sR,uGrC.r<0.&&uGrC.r>-1.?.25:.55,cv); sN.xy*=1.-cv*.6; sG+=l_g*uLC.z*bv*(1.-cv*.75);
 }
#endif
`;

const VS = `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.);} `;
const FS = (g) => `in vec2 vUv; out vec4 o; uniform vec2 px; uniform float md;
${NOISE}
void ev(vec2 u, out vec3 c, out float h, out float r){ c=vec3(1.); h=.5; r=0.; ${g}\n }
void main(){ vec4 s=vec4(0.); for(int k=0;k<4;k++){ vec3 c; float h,r; ev(fract(vUv+(vec2(k&1,k>>1)-.5)*.5*px),c,h,r); s+=md>.5?vec4(h,0.,0.,1.):vec4(clamp(c*.5,0.,1.),clamp(.5+r,0.,1.)); } o=s*.25; }`;
const FS2 = `in vec2 vUv; out vec4 o; uniform sampler2D H; uniform vec2 px,str;
float q(float x,float y){ return texture(H,vUv+vec2(x,y)*px).r; }
void main(){ float l=q(-1.,0.),r=q(1.,0.),d=q(0.,-1.),u=q(0.,1.); vec3 n=normalize(vec3((l-r)*str.x,(d-u)*str.y,1.)); o=vec4(n*.5+.5,clamp(q(0.,0.),0.,1.));} `;

let R, quad, cam, nrm = {}, SC = 1; const wait = []; // SC:描く細かさの倍率。1未満（GPUの無い機械）では、無地のまま先に使い、手が空いた時に1枚ずつ描く
export function texScale(k) { SC = k; }
export function texStep(ms) { const s = performance.now(); let n = 0; while (wait.length && (n === 0 || performance.now() - s < ms)) { need(wait.shift()); n++; } return n; }
export const texLeft = () => wait.length;
// run=色むら runN=凹凸。軽い描き方は凹凸を使わないので、書き出しで要る時だけ描く
const need = (t, all) => { for (const k of all ? ['run', 'runN'] : ['run']) { const f = t[k]; if (f) { t[k] = null; f(); } } return t; };
const flat = {}, BOLD = new Set(['wood', 'marble', 'terrazzo', 'rattan', 'cane', 'stone', 'brickface', 'tatamiT', 'corkT', 'knit']); // 遠目でも見て分かる柄。GPUの無い機械ではこれだけを描く
function later(t, run, runN, bold) { t.re = [run, runN, bold]; if (SC >= 1) { run(); runN(); return t; } for (const [rt, z] of [[t.rtA, 0.5], [t.rtB, 1]]) { if (flat.m) flat.m.uniforms.z.value = z; draw('out vec4 o; uniform float z; void main(){ o=vec4(.5,.5,z,.5); }', { z: { value: z } }, rt, null, flat); } t.run = run; t.runN = runN; if (bold) wait.push(t); return t; }
const cache = new Map(); // nrm:高さ→凹凸の変換は全種で使い回す
// GPUとの接続が切れると焼き込んだ絵は消えるので、同じ順番（下地→組み合わせ）で描き直す
export function retex() { wait.length = 0; for (const t of cache.values()) later(t, ...t.re); }
export function initTex(renderer) { if (R && R !== renderer) { cache.clear(); nrm = {}; flat.m = null; } R = renderer; cam = new THREE.Camera(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; }
const rtOpt = () => ({ depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: SC < 1 ? 1 : Math.min(8, R.capabilities.getMaxAnisotropy()) });
function draw(fs, uniforms, rt, defines, keep) { const m = keep?.m || new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms, defines: defines || {}, depthTest: false, depthWrite: false }), old = R.getRenderTarget(), ac = R.autoClear, sm = R.shadowMap.needsUpdate; R.autoClear = true; R.shadowMap.needsUpdate = false; quad.material = m; if (keep) keep.m = m; R.setRenderTarget(rt); R.render(quad, cam); R.setRenderTarget(old); R.autoClear = ac; R.shadowMap.needsUpdate = sm; if (!keep) m.dispose(); }
// 1種類分のタイル。組み合わせの床や壁（板張り・タイルなど）は composite で焼き込む
export function tex(kind) {
  if (cache.has(kind)) return cache.get(kind); const D = TILES[kind]; if (!D) return composite(kind);
  const [w, h] = D.s.map((v) => Math.max(64, Math.round(v * SC))), px = new THREE.Vector2(1 / w, 1 / h), a = new THREE.WebGLRenderTarget(w, h, rtOpt()), b = new THREE.WebGLRenderTarget(w, h, rtOpt()); const t = { tint: a.texture, normal: b.texture, rtA: a, rtB: b, size: [w, h], tile: D.t }; t.tint.repeat.set(1 / D.t[0], 1 / D.t[1]); t.normal.repeat.copy(t.tint.repeat); cache.set(kind, t); const K = { m: warm.get(kind) }, un = K.m ? K.m.uniforms : { px: { value: px }, md: { value: 0 } }; warm.delete(kind);
  return later(t, () => { un.md.value = 0; draw(FS(D.g), un, a, null, K); }, () => { const H = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); un.md.value = 1; draw(FS(D.g), un, H, null, K); K.m.dispose(); const k = D.a * 1e-3 / 2; if (nrm.m) { const q = nrm.m.uniforms; q.H.value = H.texture; q.px.value = px; q.str.value.set((k * w) / D.t[0], (k * h) / D.t[1]); } draw(FS2, { H: { value: H.texture }, px: { value: px }, str: { value: new THREE.Vector2((k * w) / D.t[0], (k * h) / D.t[1]) } }, b, null, nrm); H.dispose(); }, BOLD.has(kind));
}
const warm = new Map();
export async function prewarm(kinds) { const g = new THREE.Group(), L = []; for (const k of kinds) { const D = TILES[k]; if (!D || cache.has(k) || warm.has(k)) continue; const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS(D.g), uniforms: { px: { value: new THREE.Vector2(1 / D.s[0], 1 / D.s[1]) }, md: { value: 0 } }, depthTest: false, depthWrite: false }); L.push([k, m]); g.add(new THREE.Mesh(quad.geometry, m)); } if (!L.length) return; await R.compileAsync(g, cam); for (const [k, m] of L) if (cache.has(k)) m.dispose(); else warm.set(k, m); }
export const LAYINFO = {}; // mat.js が割り付けの設定を入れる
function composite(kind) {
  const L = LAYINFO[kind]; if (!L) return tex('paint'); const base = tex(L.tint), [tw, th] = L.bake, k = (1024 * Math.min(1, SC * 1.5)) / Math.max(tw, th), w = Math.max(64, Math.round(tw * k)), h = Math.max(64, Math.round(th * k)), a = new THREE.WebGLRenderTarget(w, h, rtOpt()), b = new THREE.WebGLRenderTarget(w, h, rtOpt());
  const fs = (m) => `in vec2 vUv; out vec4 o; uniform vec2 uTW; uniform sampler2D map,normalMap; uniform float uN;\n${SURF_PARS}\nvoid main(){ vec2 P0=vUv*uTW,dX=dFdx(P0),dY=dFdy(P0),dV=vec2(0.); vec4 diffuseColor=vec4(1.);\n${SURF}\n vec2 n2=sN.xy*uN; ${m ? 'vec2 pn=vec2(-sD.y,sD.x); vec3 n=normalize(vec3(sD*n2.x+pn*n2.y+sG,max(sN.z,.2))); o=vec4(n*.5+.5,1.);' : 'o=vec4(clamp(diffuseColor.rgb*.5,0.,1.),clamp(.5+sR,0.,1.));'} }`;
  const u = { ...L.uniforms(), map: { value: base.tint }, normalMap: { value: base.normal }, uTW: { value: new THREE.Vector2(tw, th) }, uN: { value: L.n } }; u.uLP = { value: new THREE.Vector2(...L.per) }; const t = { tint: a.texture, normal: b.texture, rtA: a, rtB: b, size: [w, h], tile: L.bake }; t.tint.repeat.set(1 / tw, 1 / th); t.normal.repeat.copy(t.tint.repeat); cache.set(kind, t); return later(t, () => { need(base); draw(fs(0), u, a, L.defines); }, () => { need(base, true); draw(fs(1), u, b, L.defines); }, true);
}
export const LAY_ID = LAYID;
export const KIND = Object.fromEntries(Object.keys(TILES).map((k, i) => [k, i]));
export const TILE = Object.fromEntries(Object.entries(TILES).map(([k, d]) => [k, [...d.t, d.a]]));
export function readTile(kind, which) { const t = need(tex(kind), true), [w, h] = t.size, buf = new Uint8Array(w * h * 4); R.readRenderTargetPixels(which === 'normal' ? t.rtB : t.rtA, 0, 0, w, h, buf); return { buf, w, h, tile: t.tile }; }
export const toSRGB = (x) => { x = Math.min(1, Math.max(0, x)); return 255 * (x < 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055); };
// 書き出し用：GPU上の質感をふつうの画像へ
export function texToCanvas(kind, which, color) {
  const { buf, w, h } = readTile(kind, which), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'), im = cx.createImageData(w, h), c = color || { r: 1, g: 1, b: 1 };
  for (let k = 0; k < w * h * 4; k += 4) { if (which === 'normal') { im.data[k] = buf[k]; im.data[k + 1] = buf[k + 1]; im.data[k + 2] = buf[k + 2]; } else { im.data[k] = toSRGB((buf[k] / 127.5) * c.r); im.data[k + 1] = toSRGB((buf[k + 1] / 127.5) * c.g); im.data[k + 2] = toSRGB((buf[k + 2] / 127.5) * c.b); } im.data[k + 3] = 255; }
  cx.putImageData(im, 0, 0); return cv;
}
