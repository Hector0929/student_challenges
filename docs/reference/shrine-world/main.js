import * as T from 'three';
const $=s=>document.querySelector(s);
let seed=5;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,rr=(a,b)=>a+rnd()*(b-a);
const h2=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),l=(a,b,t)=>a+(b-a)*t;return l(l(h2(i,j),h2(i+1,j),u),l(h2(i,j+1),h2(i+1,j+1),u),v)};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t;
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- 積木與材質 ---------- */
const UB=new T.BoxGeometry(1,1,1),UC=new T.CylinderGeometry(.5,.5,1,10),UK=new T.ConeGeometry(.5,1,7),US=new T.IcosahedronGeometry(.5,1),UR=new T.DodecahedronGeometry(.5,0),UQ=new T.CylinderGeometry(.35,.5,1,4),UP=new T.CylinderGeometry(0,.72,1,4);
const UT=(()=>{const s=new T.Shape();s.moveTo(-.5,0);s.lineTo(.5,0);s.lineTo(0,1);s.closePath();const g=new T.ExtrudeGeometry(s,{depth:1,bevelEnabled:false});g.translate(0,0,-.5);g.rotateY(Math.PI/2);return g})();
const cache=new Map(),Mt=c=>{if(!cache.has(c))cache.set(c,new T.MeshLambertMaterial({color:c,flatShading:true}));return cache.get(c)};
const L=c=>new T.MeshLambertMaterial({color:c,flatShading:true});
const M={grass:L('#7fbf45'),cone:[L('#3f9e3c'),L('#4aa944')],bloom:[L('#f6b8cc'),L('#f3a6bf'),L('#f9c9d7')],rice:[L('#9bd15a'),L('#86c24a')],
 ground:new T.MeshLambertMaterial({vertexColors:true,flatShading:true}),water:new T.MeshLambertMaterial({vertexColors:true,flatShading:true}),
 glow:new T.MeshLambertMaterial({color:'#ffe39a',emissive:'#ffd06a',emissiveIntensity:.3,flatShading:true}),lamp2:new T.MeshLambertMaterial({color:'#ffb35c',emissive:'#ff9a3c',emissiveIntensity:.3,flatShading:true}),snow:L('#f4f8fa')};
function P(g,geo,w,h,d,x,y,z,m,o={}){const e=new T.Mesh(geo,typeof m=='string'?Mt(m):m);e.scale.set(w,h,d);e.position.set(x,y+(o.c?0:h/2),z);e.rotation.set(o.rx||0,o.ry||0,o.rz||0,'YXZ');e.castShadow=o.sh!==false;e.receiveShadow=true;g.add(e);return e}
const B=(g,...a)=>P(g,UB,...a);
const RED='#d9472b',DARK='#3a2b24',STONE='#a8a49b',CREAM='#f2ead8';

/* ---------- 物件 ---------- */
function torii(g,col=RED,s=1){const o=new T.Group();o.scale.setScalar(s);g.add(o);const cap=col==STONE?'#8f8b83':DARK;
 for(const a of[-1,1]){P(o,UC,.22,2.1,.22,a*.85,0,0,col);B(o,.32,.2,.32,a*.85,0,0,cap)}B(o,2.1,.16,.18,0,1.6,0,col);B(o,2.6,.18,.26,0,2.05,0,col);B(o,2.8,.12,.34,0,2.22,0,cap);B(o,.16,.42,.14,0,1.7,0,col);return o}
function lantern(g,wood=false){const c=wood?'#8a5532':STONE;B(g,.42,.14,.42,0,0,0,c);P(g,UC,.16,.5,.16,0,.14,0,c);B(g,.36,.08,.36,0,.64,0,c);B(g,.26,.26,.26,0,.72,0,M.glow,{sh:false});P(g,UP,.5,.26,.5,0,.98,0,wood?DARK:'#8f8b83',{ry:.785})}
function fox(g){B(g,.4,.3,.4,0,0,0,STONE);P(g,US,.3,.42,.3,0,.3,0,'#ece6da');P(g,US,.24,.22,.26,0,.68,.04,'#ece6da');for(const b of[-1,1])P(g,UP,.1,.18,.1,b*.07,.82,0,'#ece6da');B(g,.26,.07,.08,0,.56,.14,RED)}
function banner(g,c){P(g,UC,.06,1.7,.06,0,0,0,DARK);B(g,.36,.04,.04,.16,1.64,0,DARK);B(g,.3,1.1,.03,.17,.5,0,c);for(let i=0;i<3;i++)B(g,.14,.04,.02,.17,1.35-i*.3,.03,'#ffffff',{sh:false})}
function coneTree(g,s){P(g,UC,.3*s,.6*s,.3*s,0,0,0,'#8a5a33');P(g,UK,1.6*s,2.6*s,1.6*s,0,.45*s,0,M.cone[(rnd()*2)|0],{ry:rnd()*6})}
function sakura(g,s){P(g,UC,.28*s,1.1*s,.28*s,0,0,0,'#8a5a33');for(const[a,b,c,r]of[[0,1.5,0,1.4],[.5,1.3,.3,1],[-.5,1.35,-.2,1.05],[.1,1.9,-.1,.9]])P(g,UR,r*s,r*.85*s,r*s,a*s,b*s,c*s,M.bloom[(rnd()*3)|0],{ry:rnd()*6})}
function rock(g,s){P(g,UR,rr(.7,1.3)*s,rr(.4,.7)*s,rr(.7,1.1)*s,0,-.1,0,'#a3a8ad',{ry:rnd()*6})}
const ROOF={tile:['#4d3a32',.16],moss:['#6f8f3e',.2],thatch:['#c9a55c',.34]};
function hall(g,{w,d,roof='tile',post=RED,lift=.35,snow=false}){
 B(g,w+.5,lift,d+.5,0,0,0,STONE);B(g,w+.2,.1,d+.2,0,lift,0,'#8a5532');const y=lift+.1,Hh=1.25;
 const n=Math.max(2,Math.round(w/.9));for(let i=0;i<=n;i++)P(g,UC,.16,Hh,.16,-w/2+i*w/n,y,d/2-.05,post);for(const a of[-1,1])P(g,UC,.16,Hh,.16,a*w/2,y,-d/2+.1,post);
 B(g,w-.15,Hh,d-.35,0,y,-.12,CREAM);B(g,w*.72,Hh*.72,.06,0,y+.12,d/2-.28,'#7a4a2a');for(let i=0;i<5;i++)B(g,.05,Hh*.72,.05,-w*.36+(i+.5)*w*.72/5,y+.12,d/2-.24,'#5a3420',{sh:false});B(g,w*.72,.05,.05,0,y+.62,d/2-.24,'#5a3420',{sh:false});
 B(g,w+.3,.12,.12,0,y+Hh,d/2-.05,post);B(g,w*.8,.1,.1,0,y+Hh-.26,d/2+.03,'#e8d48a',{sh:false});for(let i=0;i<3;i++)B(g,.1,.22,.02,(i-1)*w*.25,y+Hh-.5,d/2+.05,'#ffffff',{sh:false});
 for(let i=0;i<3;i++)B(g,Math.min(1.2,w*.6),lift*(1-i/3),.26,0,0,d/2+.38+i*.24,'#bdb9af');
 const[rc,th]=ROOF[roof],a=.6,sl=d/2+.55,L=w+.8,yr=y+Hh+.05,ta=Math.tan(a);
 P(g,UT,w-.15,(d-.35)/2*ta,d-.35,0,y+Hh,-.12,CREAM);
 for(const s of[-1,1]){P(g,UB,L,th,sl/Math.cos(a)+.05,0,yr+sl/2*ta+th/2,s*sl/2,rc,{rx:s*a,c:1});if(snow)P(g,UB,L-.1,.08,sl/Math.cos(a)*.75,0,yr+sl*.4*ta+th+.04,s*sl*.4,M.snow,{rx:s*a,c:1,sh:false})}
 if(roof=='moss')for(let i=0;i<6;i++){const s=i%2?1:-1;P(g,UR,rr(.3,.55),.2,rr(.3,.5),rr(-L/2+.3,L/2-.3),yr+sl*.5*ta+.12,s*sl*.5,'#86a84a',{rx:s*a,sh:false})}
 B(g,L+.2,.22,.32,0,yr+sl*ta,0,DARK);for(const e of[-1,1])for(const s of[-1,1])B(g,.1,.8,.1,e*(L/2-.05),yr+sl*ta,s*.14,DARK,{rx:s*.5});
 if(roof!='thatch'){const k=Math.max(2,Math.round(w/.8));for(let i=0;i<k;i++)P(g,UC,.14,.5,.14,-w/2+(i+.5)*w/k,yr+sl*ta+.25,0,'#8a5532',{rz:Math.PI/2,c:1})}}
function kid(){const g=new T.Group(),b=new T.Group();g.add(b);const leg=a=>{const p=new T.Group();p.position.set(a*.09,.36,0);B(p,.13,.36,.15,0,-.36,0,'#2f4a7a');b.add(p);return p},arm=a=>{const p=new T.Group();p.position.set(a*.27,.72,0);B(p,.11,.36,.13,0,-.36,0,'#4aa3e8');b.add(p);return p};
 const legs=[leg(-1),leg(1)];B(b,.42,.42,.28,0,.34,0,'#4aa3e8');B(b,.44,.1,.3,0,.7,0,'#f4d35e');const arms=[arm(-1),arm(1)];B(b,.38,.36,.34,0,.78,0,'#f3cfa6');B(b,.42,.14,.38,0,1.1,-.01,'#4a3426');B(b,.42,.22,.1,0,.95,-.17,'#4a3426');
 for(const a of[-1,1]){B(b,.07,.08,.03,a*.09,.92,.17,'#333',{sh:false})}B(b,.08,.03,.02,0,.86,.175,'#d9776a',{sh:false});return{g,b,legs,arms}}

/* ---------- 地面與水 ---------- */
function ground(sc,flat=11){const g=new T.PlaneGeometry(90,90,45,45).rotateX(-Math.PI/2).toNonIndexed(),p=g.attributes.position,col=[];
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),f=clamp((Math.hypot(x,z)-flat)/8,0,1);p.setY(i,(noise(x*.15+5,z*.15)-.4)*1.8*f)}
 for(let i=0;i<p.count;i+=3){const v=[1,.94,1.06,.89][(h2(p.getX(i),p.getZ(i))*4)|0];for(let k=0;k<3;k++)col.push(v,v,v)}
 g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();const m=new T.Mesh(g,M.ground);m.receiveShadow=true;sc.add(m)}
function pond(g,rx,rz,sd){const pts=[];for(let i=0;i<18;i++){const a=i/18*6.283,r=1+(noise(Math.cos(a)*1.3+sd,Math.sin(a)*1.3)-.5)*.3;pts.push(new T.Vector2(Math.cos(a)*r*rx,Math.sin(a)*r*rz))}
 const mk=(ps,y,m)=>{let geo=new T.ShapeGeometry(new T.Shape(ps));if(m===M.water){geo=geo.toNonIndexed();const c=[];for(let i=0;i<geo.attributes.position.count;i+=3){const v=i%6?1:.86;for(let k=0;k<3;k++)c.push(v,v,v)}geo.setAttribute('color',new T.Float32BufferAttribute(c,3))}const e=new T.Mesh(geo,m);e.rotation.x=-Math.PI/2;e.position.y=y;e.receiveShadow=true;g.add(e)};
 mk(pts.map(p=>p.clone().multiplyScalar(1.13)),.02,Mt('#e6d6a8'));mk(pts,.05,M.water);
 for(let i=0;i<10;i++){const a=i/10*6.28+.3,o=new T.Group();o.position.set(Math.cos(a)*rx*1.25,0,Math.sin(a)*rz*1.25);rock(o,.7);g.add(o)}
 for(let i=0;i<5;i++)P(g,UC,.55,.04,.55,rr(-rx,rx)*.6,.07,rr(-rz,rz)*.6,'#4fae52',{sh:false})}
function riceField(g,w,d){B(g,w,.12,d,0,0,0,'#8a6a3e');const n=Math.round(w/.58);for(let i=0;i<n;i++)B(g,.32,.22,d-.3,-w/2+.29+i*w/n,.12,0,M.rice[i%2],{sh:false})}

/* ---------- 季節與時間 ---------- */
const SEA=[{n:'春',grass:'#7fbf45',bloom:['#f6b8cc','#f3a6bf','#f9c9d7'],cone:['#3f9e3c','#4aa944'],rice:['#9bd15a','#86c24a'],water:'#3c8fd8',pt:'#f8bfd0',ban:'#e2708f'},
 {n:'夏',grass:'#6cb83a',bloom:['#5fb84a','#4fa83e','#72c45a'],cone:['#2f8f36','#3c9e3e'],rice:['#7fc64a','#6cb83f'],water:'#2f8fd6',pt:'#eaff8a',ban:'#3b78c4',fly:1},
 {n:'秋',grass:'#a9b74b',bloom:['#f08a3c','#e5672e','#f5a94a'],cone:['#4a8f3c','#5a9a3e'],rice:['#e8c54c','#dcb63e'],water:'#3c86c8',pt:'#ef8a3a',ban:'#c9472b'},
 {n:'冬',grass:'#e6eef0',bloom:['#ffffff','#eef3f6','#dfe8ee'],cone:['#86b09a','#94bca6'],rice:['#d9cfa8','#cfc49a'],water:'#8fc3e6',pt:'#ffffff',ban:'#3b4a66',snow:1}];
const HRS=[{sky:'#ffffff',gnd:'#5f8f3e',hi:1.7,sun:'#fff3df',si:2.3,sp:[9,20,13],nt:0},{sky:'#f3c7b4',gnd:'#6a5a4a',hi:1.15,sun:'#ffa866',si:1.9,sp:[15,8,5],nt:.45},{sky:'#8094d6',gnd:'#2a3a40',hi:.62,sun:'#a9bdff',si:.35,sp:[5,20,9],nt:1}];
const KEY='shrine-blocks-v2';let S={season:0,hour:0,mode:'A',sh:{x:2.4,z:2.4,w:3,d:4}};try{Object.assign(S,JSON.parse(localStorage.getItem(KEY))||{})}catch(_){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(_){}};
const hemi=new T.HemisphereLight('#fff','#5f8f3e',1.7),sun=new T.DirectionalLight('#fff3df',2.3);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:1,far:70});sun.shadow.bias=-.0008;sun.shadow.normalBias=.03;
let NT=0;const C=c=>new T.Color(c),tmp=new T.Vector3();
function look(t){const s=SEA[S.season],h=HRS[S.hour],k=(m,c)=>m.color.lerp(C(c),t);k(M.grass,s.grass);k(M.ground,s.grass);k(M.water,s.water);s.bloom.forEach((c,i)=>k(M.bloom[i],c));s.cone.forEach((c,i)=>k(M.cone[i],c));s.rice.forEach((c,i)=>k(M.rice[i],c));
 hemi.color.lerp(C(h.sky),t);hemi.groundColor.lerp(C(h.gnd),t);hemi.intensity=lerp(hemi.intensity,h.hi,t);sun.color.lerp(C(h.sun),t);sun.intensity=lerp(sun.intensity,h.si,t);sun.position.lerp(tmp.set(...h.sp),t);NT=lerp(NT,h.nt,t);
 M.glow.emissiveIntensity=.25+NT*1.3;M.lamp2.emissiveIntensity=.2+NT*1.4;pm.color.lerp(C(s.pt),t)}

/* ---------- 飄落物 ---------- */
const PN=70,pg=new T.BufferGeometry(),pp=new Float32Array(PN*3),ps=[];for(let i=0;i<PN;i++){ps.push([rr(-12,12),rr(0,9),rr(-12,12),rr(.4,1),rnd()*6]);}pg.setAttribute('position',new T.BufferAttribute(pp,3));
const pm=new T.PointsMaterial({color:'#f8bfd0',size:5,sizeAttenuation:false}),parts=new T.Points(pg,pm);parts.frustumCulled=false;
function stepParts(dt,t){const fly=SEA[S.season].fly&&NT>.5;for(let i=0;i<PN;i++){const q=ps[i];if(fly){q[1]=1+Math.sin(t*.7+q[4]*3)*.8+q[3];q[0]+=Math.sin(t*.4+q[4])*dt*.6;q[2]+=Math.cos(t*.3+q[4])*dt*.6}else{q[1]-=dt*q[3]*(S.season==3?.7:.45);q[0]+=Math.sin(t+q[4])*dt*.5;if(q[1]<0)q[1]=10}pp.set([q[0]+tg().x,q[1],q[2]+tg().z],i*3)}pg.attributes.position.needsUpdate=true;
 pm.size=(fly?4:S.season==1?0:3.5)*Math.min(devicePixelRatio,2);pm.opacity=1}

/* ---------- 共用：生長、行走 ---------- */
function piece(W,x,y,z,birth,kind='drop',ry=0){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;g.userData={birth,kind,y};W.sc.add(g);W.pieces.push(g);return g}
function grow(W,clock){for(const g of W.pieces){const{birth,kind,y}=g.userData,t=clamp((clock-birth)/.6,0,1);if(t>=1&&g.userData.done)continue;g.userData.done=t>=1;g.visible=t>0;if(!g.visible)continue;
 const e=1+2.7*(t-1)**3+1.7*(t-1)**2;if(kind=='rise'){g.scale.set(1,Math.max(.001,e),1)}else{g.scale.setScalar(Math.max(.001,Math.min(1.15,e)));g.position.y=y+(1-t)**2*3}}}
function walker(W){const k=kid();W.sc.add(k.g);W.kid={...k,path:[],face:0};k.g.position.set(...W.start)}
function route(W,tx,tz){const G=.5,R=13,n=R*2/G,idx=(x,z)=>[Math.round((x+R)/G),Math.round((z+R)/G)],pos=(i,j)=>[i*G-R,j*G-R],ok=(i,j)=>{if(i<0||j<0||i>n||j>n)return false;const[x,z]=pos(i,j);return!W.blocked(x,z)};
 const k=W.kid.g.position,[si,sj]=idx(k.x,k.z),[ti,tj]=idx(tx,tz);if(!ok(ti,tj))return null;const prev=new Map([[si*1000+sj,-1]]),q=[[si,sj]];
 while(q.length){const[i,j]=q.shift();if(i==ti&&j==tj){const out=[];let c=i*1000+j;while(c!=-1){out.unshift(pos(Math.floor(c/1000),c%1000));c=prev.get(c)}out.shift();out.push([tx,tz]);return out}
  for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const I=i+a,J=j+b,key=I*1000+J;if(prev.has(key)||!ok(I,J))continue;const[x0,z0]=pos(i,j),[x1,z1]=pos(I,J);if(Math.abs(W.H(x1,z1)-W.H(x0,z0))>.45)continue;if(a&&b&&(!ok(I,j)||!ok(i,J)))continue;prev.set(key,i*1000+j);q.push([I,J])}}return null}
function stepKid(W,dt,t){const K=W.kid,p=K.g.position;if(K.path.length){const[x,z]=K.path[0],dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz),st=dt*2.8;K.face=Math.atan2(dx,dz);if(d<=st){p.x=x;p.z=z;K.path.shift()}else{p.x+=dx/d*st;p.z+=dz/d*st}}
 p.y=W.H(p.x,p.z);const a=K.g.rotation.y,df=((K.face-a+Math.PI*3)%(Math.PI*2))-Math.PI;K.g.rotation.y=a+df*.25;const w=K.path.length&&!still?Math.sin(t*13):0;
 K.legs[0].rotation.x=w*.6;K.legs[1].rotation.x=-w*.6;K.arms[0].rotation.x=-w*.5;K.arms[1].rotation.x=w*.5;K.b.position.y=Math.abs(w)*.05}

/* ---------- 場景 A：山中參道 ---------- */
function buildA(){seed=21;const W={sc:new T.Scene(),pieces:[],lamps:[],obst:[],start:[-1.2,0,6.6],target:new T.Vector3(-1.2,1.1,1.4),span:[7.4,9.6],grow:5.2};ground(W.sc);
 const T1=[-7,2,-7,2,1.4],T2=[-6.5,-.5,-6.5,-1.1,2.8],ST=[[-2.75,-1.25,2,3.9,1.4,0],[-2.75,-1.25,-1.1,.9,2.8,1.4]],PD={x:5.4,z:-.6,rx:3,rz:2.6},RF={x:-6.2,z:5.6,w:4.2,d:3};
 const inR=(r,x,z)=>x>=r[0]&&x<=r[1]&&z>=r[2]&&z<=r[3];
 W.H=(x,z)=>{for(const[a,b,c,d,y0,y1]of ST)if(x>=a&&x<=b&&z>=c&&z<=d)return lerp(y0,y1,(z-c)/(d-c));if(inR(T2,x,z))return 2.8;if(inR(T1,x,z))return 1.4;return 0};
 W.blocked=(x,z)=>Math.hypot(x,z)>12.5||((x-PD.x)/(PD.rx*1.15))**2+((z-PD.z)/(PD.rz*1.15))**2<1||Math.abs(x-RF.x)<RF.w/2&&Math.abs(z-RF.z)<RF.d/2||W.obst.some(([a,b,r])=>Math.hypot(x-a,z-b)<r);
 const terrace=(r,b)=>{const[x0,x1,z0,z1,top]=r,sx=x1-x0,sz=z1-z0,g=piece(W,(x0+x1)/2,0,(z0+z1)/2,b,'rise');B(g,sx,top-.12,sz,0,0,0,'#9aa0a6');B(g,sx+.12,.12,sz+.12,0,top-.12,0,'#b4b9be');B(g,sx-.05,.06,sz-.05,0,top,0,M.grass,{sh:false});
  for(let i=0;i<Math.round(sx/1.1);i++)B(g,.9,.05,.04,-sx/2+.55+i*1.1,top*.45,sz/2+.02,'#8a9096',{sh:false});for(let i=0;i<Math.round(sz/1.1);i++)B(g,.04,.05,.9,sx/2+.02,top*.45,-sz/2+.55+i*1.1,'#8a9096',{sh:false})};
 terrace(T1,.05);terrace(T2,.45);
 ST.forEach(([a,b,c,d,y0,y1],k)=>{const n=7;for(let i=0;i<n;i++){const t=i/n,g=piece(W,(a+b)/2,y1,c+(d-c)*(t+.5/n),.9+k*.5+(n-i)*.05,'rise');B(g,1.5,(y0-y1)*(1-t)+.02,(d-c)/n,0,0,0,i%2?'#c9c6bd':'#bdb9af')}});
 for(let z=.9;z<2;z+=.42)B(piece(W,-2,1.4,z+.2,1.5),1.3,.05,.36,0,0,0,'#cfccc3',{sh:false});
 [[-2,4.2],[-1.6,5.4],[-.6,6.4],[.8,7.3],[2.2,8.4]].forEach(([x,z],i)=>B(piece(W,x,0,z,1.2+i*.08,'drop',i*.15),1.4,.06,1.1,0,0,0,'#d8cfb8',{sh:false}));
 [[4.6,0,1.05,1.9],[1.6,1.4,.9,2.3],[-.3,2.8,.95,2.7]].forEach(([z,y,s,b])=>{torii(piece(W,-2,y,z,b),RED,s);for(const a of[-1,1])W.obst.push([-2+a*.9*s,z,.3])});
 const lamp=(x,y,z,b)=>{lantern(piece(W,x,y,z,b));W.obst.push([x,z,.35]);W.lamps.push([x,y+.85,z,b+.4])};
 [[4.1,0],[2.7,0]].forEach(([z,y],i)=>{for(const a of[-1,1])lamp(-2+a*1.25,y,z,2+i*.2)});[-.6,.6].forEach((z,i)=>{for(const a of[-1,1])lamp(-2+a*1.2,1.4,z+.9,2.5+i*.2)});for(const a of[-1,1])lamp(-2+a*1.6,2.8,-1.6,3);
 for(const a of[-1,1]){fox(piece(W,-2+a*1.7,1.4,1.5,2.7));W.obst.push([-2+a*1.7,1.5,.35])}
 hall(piece(W,-2.6,2.8,-4.3,3.2),{w:2.8,d:2.2});W.obst.push([-2.6,-4.6,1.9],[-4,-4.3,1],[-1.2,-4.3,1]);
 {const g=piece(W,PD.x,0,PD.z,1,'drop');pond(g,PD.rx,PD.rz,3);B(g,1.6,.12,.7,.2,.08,2.95,RED);W.koi=[0,1,2].map(i=>P(g,US,.5,.12,.18,0,.06,0,i==1?'#ffffff':'#f08a3c',{sh:false}))}
 riceField(piece(W,RF.x,0,RF.z,1.2,'rise'),RF.w,RF.d);
 const tree=(f,x,y,z,s)=>{f(piece(W,x,y,z,1+Math.hypot(x+2,z+2)*.11+rnd()*.3),s);W.obst.push([x,z,.6*s])};
 [[-6,1.4,-1,1],[-6.2,2.8,-5.6,.95],[1.2,1.4,-5.5,1],[.8,0,5.3,.9],[3,0,3.6,.8],[-.2,2.8,-6,.8]].forEach(([x,y,z,s])=>tree(sakura,x,y,z,s));
 let n=0,t=0;while(n<38&&t<3000){t++;const a=rnd()*6.283,r=rr(9.5,24),x=Math.cos(a)*r,z=Math.sin(a)*r;if(x>0&&x<11&&z>-5&&z<4||x<-3&&x>-10&&z>3.5&&z<8)continue;n++;tree(coneTree,x,0,z,rr(.9,1.4))}
 for(let i=0;i<10;i++){const a=rnd()*6.28,r=rr(9,18);rock(piece(W,Math.cos(a)*r,0,Math.sin(a)*r,1.5+rnd()),1)}
 W.lights=[[-2,.85,4.1],[-2,2.2,1.2],[-2,3.65,-1.6],[-2.6,4,-3]].map(([x,y,z],i)=>{const l=new T.PointLight('#ffc46a',0,6,1.5);l.position.set(x,y,z);W.sc.add(l);return l});
 walker(W);W.kid.g.visible=false;W.tick=(dt,t,clock)=>{grow(W,clock);W.kid.g.visible=clock>W.grow-1;W.lights.forEach((l,i)=>l.intensity=NT*7*clamp((clock-2-i*.4)/.5,0,1));W.koi.forEach((k,i)=>{const a=t*(.3+i*.07)*(i%2?1:-1)+i*2;k.position.set(Math.cos(a)*(1+i*.4),.06,Math.sin(a)*(.8+i*.3));k.rotation.y=-a+(i%2?0:Math.PI)})};
 W.pick=e=>{aim(e);const r=ray.ray,p=new T.Vector3();for(let t=20;t<120;t+=.08){r.at(t,p);if(p.y<=W.H(p.x,p.z))return p}return null};return W}

/* ---------- 場景 B：造一座神社 ---------- */
const TL=1.2;
function buildB(){seed=99;const W={sc:new T.Scene(),pieces:[],start:[3.5,0,6],target:new T.Vector3(0,.4,0),span:[7.6,9.6],grow:0,H:()=>0};ground(W.sc,14);
 const PD={x:-6.6,z:-1.6,rx:4.4,rz:3.6},RF={x:2.4,z:-8.2,w:7.5,d:4},GR=[[7.2,-1],[8.8,1.4],[7.6,3.6],[10,-2.6],[10.4,3.8],[9.2,-5],[11.6,.6]];
 const pg=new T.Group();pg.position.set(PD.x,0,PD.z);W.sc.add(pg);pond(pg,PD.rx,PD.rz,7);B(pg,.9,.1,2.2,PD.rx*.95,.08,.2,RED);W.koi=[0,1,2,3,4].map(i=>P(pg,US,.5,.12,.18,0,.06,0,i%3==1?'#ffffff':'#f08a3c',{sh:false}));
 const rf=new T.Group();rf.position.set(RF.x,0,RF.z);W.sc.add(rf);riceField(rf,RF.w,RF.d);
 GR.forEach(([x,z],i)=>{const g=new T.Group();g.position.set(x,0,z);W.sc.add(g);(i%3==1?coneTree:sakura)(g,rr(1,1.25))});
 let n=0,t=0;while(n<34&&t<3000){t++;const a=rnd()*6.283,r=rr(13,26),x=Math.cos(a)*r,z=Math.sin(a)*r;n++;const g=new T.Group();g.position.set(x,0,z);W.sc.add(g);coneTree(g,rr(.9,1.4))}
 for(const[x,z]of[[-12,6],[-3,-11],[12,9],[-13,-8],[4,11]]){const g=new T.Group();g.position.set(x,0,z);W.sc.add(g);sakura(g,1)}
 W.shr=new T.Group();W.sc.add(W.shr);W.mark=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.35,depthWrite:false}));W.mark.position.y=.03;W.sc.add(W.mark);
 const rect=(o=S.sh)=>[o.x,o.z,o.w*TL/2,o.d*TL/2];
 const pondD=([x,z,hw,hd])=>{const px=clamp(PD.x,x-hw,x+hw),pz=clamp(PD.z,z-hd,z+hd);return Math.hypot((px-PD.x)/PD.rx,(pz-PD.z)/PD.rz)};
 const treeD=([x,z,hw,hd])=>Math.min(...GR.map(([a,b])=>Math.hypot(Math.max(0,Math.abs(a-x)-hw),Math.max(0,Math.abs(b-z)-hd))-1.1));
 const fieldD=([x,z,hw,hd])=>Math.max(Math.abs(RF.x-x)-hw-RF.w/2,Math.abs(RF.z-z)-hd-RF.d/2);
 W.bad=(o=S.sh)=>{const r=rect(o);return pondD(r)<1.12?'會掉進池塘':treeD(r)<0?'碰到樹木了':fieldD(r)<0?'壓到稻田了':Math.abs(o.x)+r[2]>13||Math.abs(o.z)+r[3]>12?'超出庭園了':''};
 W.env=()=>{const r=rect();return pondD(r)<1.45?'water':treeD(r)<1.4?'wood':fieldD(r)<1.4?'field':'open'};
 W.blocked=(x,z)=>{const[a,b,hw,hd]=rect();return Math.hypot(x,z)>12.5||((x-PD.x)/(PD.rx*1.12))**2+((z-PD.z)/(PD.rz*1.12))**2<1||Math.abs(x-a)<hw+.2&&Math.abs(z-b)<hd+.2||GR.some(([p,q])=>Math.hypot(x-p,z-q)<.8)};
 W.lights=[0,1].map(()=>{const l=new T.PointLight('#ffc46a',0,6,1.5);W.sc.add(l);return l});
 walker(W);W.pop=1;
 W.tick=(dt,t)=>{W.koi.forEach((k,i)=>{const a=t*(.25+i*.05)*(i%2?1:-1)+i*2;k.position.set(Math.cos(a)*(1+i*.5),.06,Math.sin(a)*(.8+i*.4));k.rotation.y=-a+(i%2?0:Math.PI)});
  const f=1-Math.exp(-dt*16),g=W.shr.position;g.x+=(S.sh.x-g.x)*f;g.z+=(S.sh.z-g.z)*f;W.pop=Math.min(1,W.pop+dt*2.5);W.shr.scale.set(1,1+Math.sin(W.pop*9)*.08*(1-W.pop),1);
  W.mark.position.x=g.x;W.mark.position.z=g.z;(W.ll||[]).forEach((p,i)=>{W.lights[i].position.set(g.x+p[0],p[1],g.z+p[2]);W.lights[i].intensity=NT*6})};
 W.pick=e=>{aim(e);return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())};return W}
function buildShrine(force){const W=WB,env=W.env(),sig=[S.sh.w,S.sh.d,env,S.season].join();if(sig==W.sig&&!force)return;W.sig=sig;W.pop=0;seed=S.sh.w*31+S.sh.d*7+3;
 W.shr.traverse(o=>{if(o.isMesh&&o.geometry!==UB&&o.geometry!==UC)o.geometry.dispose?.()});W.shr.clear();const g=W.shr,w=S.sh.w*TL,d=S.sh.d*TL,water=env=='water',sea=S.season;
 if(water){const n=Math.round(d/.4);for(let i=0;i<n;i++)B(g,w,.12,d/n*.92,0,.45,-d/2+(i+.5)*d/n,['#a8673a','#b8774a','#9a5f36'][i%3]);for(const a of[-1,1])for(let i=0;i<=S.sh.d;i++)P(g,UC,.18,.9,.18,a*(w/2-.1),-.4,-d/2+.1+i*(d-.2)/S.sh.d,RED)}
 else{const cs=env=='field'?['#d8c49a','#cdb68a']:['#cfccc3','#bdb9af','#c6c2b8'],nx=S.sh.w*2,nz=S.sh.d*2;for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)B(g,w/nx*.95,.16,d/nz*.95,-w/2+(i+.5)*w/nx,0,-d/2+(j+.5)*d/nz,cs[(i*3+j*5)%cs.length],{sh:false})}
 const fy=water?.57:.16,hd=Math.min(d*.48,S.sh.d>=6?3:2.3),hw=Math.max(1.7,w-.9),hz=-d/2+hd/2+.35,h=new T.Group();h.position.set(0,fy,hz);g.add(h);hall(h,{w:hw,d:hd,roof:{water:'tile',wood:'moss',field:'thatch',open:'tile'}[env],post:water?RED:env=='open'?RED:'#6d4127',snow:sea==3});
 const z0=hz+hd/2+1.1,zf=d/2-.35,tc={water:RED,wood:'#7d8571',field:'#8a5532',open:STONE}[env],ts=Math.min(1,(w-.2)/2.4);W.ll=[];
 if(zf>z0-.3){const o=new T.Group();o.position.set(0,fy,zf);g.add(o);torii(o,tc,ts);if(sea==3)B(o,2.7*ts,.08,.3,0,2.34*ts,0,M.snow,{sh:false});
  if(water)for(let z=zf-.9;z>z0;z-=.9){const q=new T.Group();q.position.set(0,fy,z);g.add(q);torii(q,tc,ts*.92)}
  const n=Math.max(1,Math.floor((zf-z0)/1.05)+1);for(let i=0;i<n;i++){const z=n<2?(zf+z0)/2-.3:lerp(zf-.6,z0,i/(n-1));for(const a of[-1,1]){const q=new T.Group();q.position.set(a*(w/2-.3),fy,z);g.add(q);if(i%2==0){lantern(q,env=='field'||water);if(W.ll.length<2)W.ll.push([a*(w/2-.3),fy+.85,z]);if(sea==3)B(q,.55,.06,.55,0,1.1,0,M.snow,{sh:false})}else banner(q,SEA[sea].ban)}}
  if(S.sh.w>=3&&zf-z0>.6)for(const a of[-1,1]){const q=new T.Group();q.position.set(a*Math.min(w*.28,1.1),fy,z0+.2);g.add(q);fox(q)}}
 if(S.sh.w>=4){const q=new T.Group();q.position.set(w/2-.7,fy,z0-.4);g.add(q);B(q,.8,.45,.45,0,0,0,STONE);B(q,.66,.03,.32,0,.45,0,'#3c8fd8',{sh:false});P(q,UC,.06,.5,.06,-.3,.45,0,'#8a5532')}
 if(env=='wood')for(let i=0;i<10;i++)P(g,UR,rr(.3,.6),.16,rr(.3,.5),rr(-w/2+.3,w/2-.3),fy-.04,rr(-d/2+.3,d/2-.3),'#7aa04a',{sh:false});
 if(env=='field')for(const a of[-1,1]){P(g,UK,.6,.9,.6,a*(w/2+.15),0,-d/2+.4,'#d8b766');B(g,.36,.08,.36,a*(w/2+.15),.45,-d/2+.4,'#8a6a3e')}
 if(sea==1){for(let i=-2;i<=2;i++)P(g,US,.22,.26,.22,i*hw*.2,fy+1.35,hz+hd/2+.25,M.lamp2,{sh:false});B(g,hw,.03,.03,0,fy+1.62,hz+hd/2+.25,DARK,{sh:false})}
 if(sea==0||sea==2)for(let i=0;i<14;i++)B(g,.12,.02,.1,rr(-w/2,w/2),fy+.01,rr(-d/2,d/2),SEA[sea].pt,{sh:false,ry:rnd()*3});
 W.mark.scale.set(w+.3,1,d+.3);label()}

/* ---------- 引擎 ---------- */
const cv=$('#c'),R=new T.WebGLRenderer({canvas:cv,antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
const cam=new T.OrthographicCamera(-1,1,1,-1,.1,200),ray=new T.Raycaster(),nd=new T.Vector2();
const aim=e=>{const r=cv.getBoundingClientRect();nd.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(nd,cam)};
const view={az:Math.PI/4,taz:Math.PI/4,zoom:1,pan:new T.Vector3(),s:10};const tg=()=>W.target.clone().add(view.pan);
let WA,WB,W,clock=99;
function fit(){const w=cv.clientWidth,h=cv.clientHeight;if(cv.width!==Math.round(w*R.getPixelRatio()))R.setSize(w,h,false);const as=w/h,s=Math.max(W.span[1],W.span[0]/as)/view.zoom,t=tg(),D=40;Object.assign(cam,{left:-s*as,right:s*as,top:s,bottom:-s});cam.position.set(t.x+Math.sin(view.az)*D*.66,t.y+D*.76,t.z+Math.cos(view.az)*D*.66);cam.lookAt(t);cam.updateProjectionMatrix();cam.updateMatrixWorld();view.s=s}
function go(m){S.mode=m;save();WA||=buildA();WB||=buildB();W=m=='A'?WA:WB;W.sc.add(hemi,sun,sun.target,parts);view.pan.set(0,0,0);view.zoom=1;view.az=view.taz=Math.PI/4;
 document.body.dataset.mode=m;document.querySelectorAll('[name=mode]').forEach(b=>b.setAttribute('aria-pressed',b.value==m));if(m=='A'){clock=still?99:-.3;say('看參道一塊塊長出來，點地面讓小人走過去')}else{buildShrine(true);WB.shr.position.set(S.sh.x,0,S.sh.z);say('拖神社可以搬家，拉白色圓鈕改大小')}}
const hint=$('#hint'),env=$('#env');function say(t){hint.textContent=t;hint.classList.remove('pop');void hint.offsetWidth;hint.classList.add('pop')}
const ENV={water:'水邊：高床、朱紅千本鳥居',wood:'林間：屋頂長青苔',field:'田邊：茅草屋頂、稻草堆',open:'草地：瓦頂、石鳥居'};
function label(b){env.textContent=b||`${ENV[WB.env()]}（寬 ${S.sh.w}・深 ${S.sh.d}）`;env.classList.toggle('bad',!!b)}

/* ---------- 觸控 ---------- */
const ptr=new Map();let drag=null,pin=0;
const zoom=z=>view.zoom=clamp(z,.7,2.6);
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,e);if(ptr.size==2){drag=null;const[a,b]=[...ptr.values()];pin=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);return}
 drag={x:e.clientX,y:e.clientY,far:0};if(W===WB){const p=W.pick(e),o=S.sh;aim(e);if(p&&(Math.abs(p.x-o.x)<o.w*TL/2+.3&&Math.abs(p.z-o.z)<o.d*TL/2+.3||ray.intersectObject(WB.shr,true).length)){drag.move={dx:o.x-p.x,dz:o.z-p.z,ox:o.x,oz:o.z}}}});
cv.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,e);if(ptr.size==2){const[a,b]=[...ptr.values()],d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);zoom(view.zoom*d/pin);pin=d;return}
 if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.far+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY;if(drag.far<6)return;
 if(drag.move){const p=W.pick(e);if(!p)return;S.sh.x=Math.round((p.x+drag.move.dx)/(TL/2))*TL/2;S.sh.z=Math.round((p.z+drag.move.dz)/(TL/2))*TL/2;const b=WB.bad();WB.mark.material.color.set(b?'#ff5a4a':'#ffffff');WB.mark.material.opacity=b?.55:.35;if(!b)buildShrine();label(b);return}
 if(W===WA)view.taz-=dx*.006;else{const k=2*view.s/cv.clientHeight,c=Math.cos(view.az),s=Math.sin(view.az);view.pan.x=clamp(view.pan.x-dx*k*c-dy*k*s*1.3,-8,8);view.pan.z=clamp(view.pan.z+dx*k*s-dy*k*c*1.3,-8,8)}});
function up(e){ptr.delete(e.pointerId);if(!drag)return;const D=drag;drag=null;
 if(D.move&&D.far>=6){if(WB.bad()){S.sh.x=D.move.ox;S.sh.z=D.move.oz;say('那裡蓋不了，神社回到原位')}WB.mark.material.color.set('#ffffff');WB.mark.material.opacity=.35;buildShrine();label();save();return}
 if(D.far>=6||e.type!='pointerup'||(W===WA&&clock<W.grow-1))return;const p=W.pick(e);if(!p)return;const r=route(W,p.x,p.z);if(r){W.kid.path=r}else say('那裡走不過去')}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('wheel',e=>{e.preventDefault();zoom(view.zoom*Math.exp(-e.deltaY*.0012))},{passive:false});
for(const[id,ax,key,lo,hi]of[['#hw','x','w',2,5],['#hd','z','d',3,7]]){const h=$(id);let o=null;
 const set=n=>{n=clamp(Math.round(n),lo,hi);const pv=S.sh[key];if(n==pv)return;const nx={...S.sh,[key]:n,[ax]:S.sh[ax]+(n-pv)*TL/2},b=WB.bad(nx);if(b){label(b);h.classList.add('no');setTimeout(()=>h.classList.remove('no'),250);return}Object.assign(S.sh,nx);buildShrine();save()};
 h.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();h.setPointerCapture(e.pointerId);o={g:WB.pick(e)[ax],n:S.sh[key]}});
 h.addEventListener('pointermove',e=>{if(o){const p=WB.pick(e);if(p)set(o.n+(p[ax]-o.g)/TL)}});const en=()=>{o=null;label()};h.addEventListener('pointerup',en);h.addEventListener('pointercancel',en);
 h.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(d){e.preventDefault();set(S.sh[key]+d)}})}
const press=(n,v)=>document.querySelectorAll(`[name=${n}]`).forEach(b=>b.setAttribute('aria-pressed',b.value==v));
document.querySelectorAll('button[name]').forEach(b=>b.onclick=()=>{const{name:n,value:v}=b;if(n=='mode')return go(v);S[n]=+v;press(n,v);if(n=='season'&&WB){WB.sig='';if(W===WB)buildShrine()}save()});
$('#zi').onclick=()=>zoom(view.zoom*1.25);$('#zo').onclick=()=>zoom(view.zoom/1.25);
$('#re').onclick=()=>{if(W===WA){clock=still?99:-.3;WA.kid.path=[];WA.kid.g.position.set(...WA.start)}else{S.sh={x:2.4,z:2.4,w:3,d:4};view.pan.set(0,0,0);buildShrine(true);save();say('神社回到原本的樣子')}};
const hnd=(el,v)=>{v.project(cam);const r=cv.getBoundingClientRect();el.style.transform=`translate(${(v.x+1)/2*r.width-22}px,${(1-v.y)/2*r.height-22}px)`};

/* ---------- 每一幀 ---------- */
let last=performance.now(),time=0;
function frame(n){requestAnimationFrame(frame);const dt=Math.min(.05,(n-last)/1000);last=n;time+=dt;clock+=dt;look(1-Math.exp(-dt*3.5));view.az+=(view.taz-view.az)*.15;
 W.tick(dt,time,clock);stepKid(W,dt,time);stepParts(dt,time);fit();if(W===WB){const g=WB.shr.position;hnd($('#hw'),new T.Vector3(g.x+S.sh.w*TL/2+.45,.2,g.z));hnd($('#hd'),new T.Vector3(g.x,.2,g.z+S.sh.d*TL/2+.45))}
 R.setClearColor(M.ground.color);R.render(W.sc,cam)}
press('season',S.season);press('hour',S.hour);look(1);NT=HRS[S.hour].nt;go(S.mode=='B'?'B':'A');frame(last);$('#load')?.remove();
window.__dbg={S,go,clock:v=>clock=v,W:()=>W,buildShrine,route};
