// Castle roofs, livery and metalwork. The builders use tile space, facing +Z.
// Cut the old crowns away at their wall plates so the new work also casts the
// right silhouette on the ground and on the rooms below.
import {Geo,V} from '../../src/geo.js';
import {shade,TAU,HP,ivy} from '../../src/kit.js';
import {donjon} from './donjon.mjs';

const HOME = {
  silk:'#1854bb',deep:'#123470',accent:'#23b4b4',light:'#67bdcc',ridge:'#388f99',
  slate:['#174773','#285799','#167491','#366da6','#215785'],gold:'#ffc354',white:'#fff0bc',
};
const RIVAL = {
  silk:'#cb2638',deep:'#601c39',accent:'#fa7130',light:'#d3736c',ridge:'#9a5343',
  slate:['#44304a','#512f42','#38344a','#463349','#63394e'],gold:'#ffb44b',white:'#ffe2be',
};
export const livery=enemy=>enemy?RIVAL:HOME;
const ink='#322537';
const edge=(g,color)=>g.mat('brass',color);
const ring=(g,y,r,t,color,n=20)=>edge(g,color).torus(0,y,0,r,t,{rx:HP,tubeSeg:4,seg:n});
const beading=(g,x,y,z,r,c)=>edge(g,c).sphere(x,y,z,r,{seg:7,rings:4});
const pole=(g,a,b,w,color)=>edge(g,color).rod(a,b,w,w,{seg:6,open:true});

export function cropCrown(kind,parts){
  if(!['bastion','walltower','keep','gate'].includes(kind))return parts;
  return parts.filter(({geometry})=>{
    const p=geometry.attributes.position;
    const indices=[];
    for(let i=0;i<p.count;i+=3){
      const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3;
      const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3;
      const z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;
      const discard=kind==='bastion'?y>4.36:kind==='walltower'?y>3.46:
        kind==='gate'?y>2.398||y>2.15&&Math.abs(x)<.06&&Math.abs(z)<.06:
        y>5.6||y>4.96&&!(x<-.55&&z>.29)&&!(x>.58&&z<-.6);
      if(!discard)indices.push(i,i+1,i+2);
    }
    if(indices.length!==p.count)geometry.setIndex(indices);
    return indices.length>0;
  });
}

// A compass with wing feathers for the home side. A black thorn with a ruby
// eye replaces the sun on the rival house's escutcheons and sails.
export function badge(g,enemy,x,y,z,r,wing=true,small=false){
  const {gold,silk,white,deep}=livery(enemy);
  const pt=(a,d,h)=>V(d*Math.sin(a),d*Math.cos(a),h);
  g.push({x,y,z,s:r});
  if(wing)for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const sx=.61-.09*i,sy=.21-.41*i;
      const tip=V(s*(2.23-.28*i),sy+.55-i*.09,.024);
      const base=V(s*sx,sy,.032);
      edge(g,i===1?gold:white).poly([V(s*sx,sy+.21,.01),tip,base]);
      edge(g,i===1?'#b8632f':gold).poly([base,tip,V(s*1.41,sy-.14,.01),V(s*sx,sy-.24,0)]);
    }
  }
  g.mat('enamel',deep).cyl(0,0,0,.96,.99,.148,{rx:HP,y:0,z:.06,seg:20});
  edge(g,gold).torus(0,0,.146,.952,.079,{seg:24,tubeSeg:4});
  if(enemy){
    for(const s of [-1,1]){
      g.mat('enamel',white).poly([V(0,-.85,.175),V(s*.19,-.06,.17),V(s*.73,.46,.16),V(s*.29,.35,.17)]);
      g.mat('enamel',gold).poly([V(0,-.47,.19),V(s*.175,.24,.19),V(0,.84,.19)]);
      edge(g,gold).poly([V(s*.21,-.29,.18),V(s*.63,-.06,.18),V(s*.36,-.52,.18)]);
    }
    g.mat('enamel',silk).sphere(0,.07,.214,.206,{sz:.62,seg:8,rings:5});
  }else{
    const count=small?8:12;
    for(let j=0;j<count;j++){
      const a=TAU*j/count;
      edge(g,j%2?gold:white).poly([pt(a-.189,.33,.169),pt(a,j%2?.7:.871,.154),pt(a+.189,.33,.169)]);
    }
    edge(g,gold).sphere(0,0,.16,.344,{seg:12,rings:6,sz:.4});
    if(!small)edge(g,white).torus(0,0,.221,.336,.03,{seg:18,tubeSeg:4});
  }
  g.pop();
}

// Cloth is pinned to the hoist and receives a per-vertex bend weight. Upper
// and lower tails follow different curves but remain joined up to the cleft.
export function pennon(g,enemy,x,y,z,size=1,angle=.22,twin=true,colors=livery(enemy)){
  const {gold,silk,white,deep,accent}=colors;
  g.push({x,y,z,ry:angle,s:size});
  g.mat('wood',ink).rod(V(0,-.06,0),V(0,1.08,0),.028,.017,{seg:8});
  for(const h of [.12,.6,1.03])ring(g,h,.023,.011,gold,8);
  beading(g,0,1.09,0,.05,gold);
  edge(g,white).cone(0,1.12,0,.045,.122,{seg:6});
  const from=g.count('flag');
  for(let row=0;row<(twin?2:1);row++){
    const len=row?1.36:1.73;
    function at(u,v){
      const split=u>.59?(u-.59)/.41:0;
      const pin=1-split*(row?.23:.215)*Math.max(0,1-Math.abs(2*v-1));
      const wave=.043*Math.sin(8.9*u+.85*v-.7*row)+.18*Math.sin(5.52*u+.6-row*.37);
      return V(u*len*pin,(row?.54:1.015)-v*(row?.108:.378)*(1-.3*u)
        +u*(.112*Math.sin(7.3*u+.25*v-row*.55)+.038-row*.061),wave*u+.012*row);
    }
    const bands=[0,.09,.37,.5,.63,.91,1];
    for(let i=0;i<22;i++) for(let j=0;j<bands.length-1;j++){
      const u=i/22,U=(i+1)/22,v=bands[j],Vv=bands[j+1];
      const trim=j===0||j===5||i===0;
      const c=trim?gold:row?accent:i>3&&i<9&&Math.abs(i-6)+Math.abs(j-2.5)<2.8?white:
          i===11||i===12?gold:j<3?silk:shade(silk,.8);
      g.mat('flag',c).poly([at(u,v),at(u,Vv),at(U,Vv),at(U,v)]);
    }
  }
  g.fly('flag',from,1.73,.19,.62);
  g.pop();
}

export function drape(g,enemy,x,y,z,w,h,simple=false){
  const {gold,silk,white,deep}=livery(enemy);
  g.push({x,y,z});
  pole(g,V(-w*.66,0,0),V(w*.66,0,0),w*.043,gold);
  for(const k of [-1,1])beading(g,k*w*.667,0,0,w*.07,gold);
  function at(u,v){
    return V(u*w,-h*(v-(enemy?.18*(1-Math.abs(2*u)):.19*Math.abs(2*u))*Math.pow(v,4)),
      .023+w*(.06*Math.sin(16*u+3*v)+v*.064));
  }
  const n=simple?6:12,m=simple?6:12;
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const a=i/n-.5,b=j/m,c=(i+1)/n-.5,d=(j+1)/m;
    const color=i===0||i===n-1||j===m-1?gold:j===0?white:
      (i+j)%2&&j===m-2?white:i<n*.35||i>n*.65?shade(silk,.77):silk;
    g.mat('enamel',color).poly([at(a,b),at(a,d),at(c,d),at(c,b)]);
  }
  if(simple){
    g.mat('brass',white).poly([V(0,-h*.18,w*.17),V(w*.18,-h*.36,w*.17),V(0,-h*.63,w*.17),V(-w*.18,-h*.36,w*.17)]);
  }else badge(g,enemy,0,-h*.371,.027+w*.11,w*.319,false,true);
  g.pop();
}

// Tiered, overlapping courses. Each has its own shadow lip. Square towers
// use four curved hips. Round ones get a bell-shaped skirt and fluted ribs.
export function spire(g,enemy,x,y,z,r,h,{square=false,low=false,copper=false,lean=0}={}){
  const {gold,ridge,slate,deep,white}=livery(enemy);
  const sectors=square?4:low?12:16;
  const count=low?6:Math.max(7,Math.ceil(h*7.4));
  const radial=t=>.042+.958*Math.pow(Math.max(0,1-t),1.42)+.119*Math.sin(2.4*t)*Math.pow(1-t,.85);
  const vertex=(j,t,extra=0,drop=0)=>{
    const theta=TAU*j/sectors+(square?Math.PI/4:0);
    const rad=r*(square?Math.SQRT2:1)*(radial(t)+extra);
    return V(rad*Math.sin(theta)+lean*t*t,h*t+drop,rad*Math.cos(theta));
  };
  g.push({x,y,z});
  for(let j=0;j<sectors;j++){
    const a=vertex(j,0,0,-.065),b=vertex(j+1,0,0,-.065);
    g.mat('wood',ink).poly([a,b,V(0,-.07,0)]);
    g.mat('wood',ink).poly([a,vertex(j,0),vertex(j+1,0),b]);
    pole(g,a,b,.016,gold);
    for(let i=0;i<count;i++){
      const t=i/count,u=(i+1)/count,lip=.037*(1-t);
      const a=vertex(j,t,lip),b=vertex(j+1,t,lip);
      const shadeScale=.88+.16*Math.cos(t*3.1)+.12*g.rng();
      const col=copper?shade(ridge,shadeScale):shade(slate[(j+Math.floor(i/2)+3*(i%2))%slate.length],shadeScale);
      const next=vertex(j+1,u),prev=vertex(j,u);
      if(!low&&square){
        // Fit each sheet to the hip. Offset the vertical seams on alternate
        // courses and leave a little flashing visible under their kicks.
        const n=Math.max(2,Math.ceil((1-t)*8.4));
        const off=i%2?.48:0;
        for(let k=0;k<n+off;k++){
          const l=Math.max(0,(k-off)/n),v=Math.min(1,(k+1-off)/n);
          const lo=a.clone().lerp(b,l),hi=a.clone().lerp(b,v);
          const q=prev.clone().lerp(next,l),p=prev.clone().lerp(next,v);
          const wear=.843+.276*g.rng();
          g.mat(copper?'verdigris':'slate',shade(col,wear)).poly([lo,hi,p,q]);
          if(k&&i<count-1)g.mat('enamel',deep).beam(lo,q,.005,.006);
        }
      }else g.mat(copper?'verdigris':'slate',col).poly([a,b,next,prev]);
      if(!low||!i||i%2===0)g.mat('enamel',deep).poly([a,vertex(j,t,-.009,-.014),vertex(j+1,t,-.009,-.014),b]);
      if(i===0||i===count-3) pole(g,a,b,i?.012:.021,gold);
      if(square||j%4===0)pole(g,vertex(j,t,lip+.009),vertex(j,u,.034*(1-u)),square?.016:.012,copper?gold:ridge);
    }
    if(!low||square)beading(g,a.x,a.y-.013,a.z,.033,gold);
  }
  g.push({x:lean,y:h});
  edge(g,gold).cyl(0,-.128,0,.053,.073,.14,{seg:10});
  ring(g,-.12,.075,.018,white,12);
  beading(g,0,.069,0,.094,gold);
  edge(g,white).cone(0,.117,0,.053,.166,{seg:9});
  g.pop().pop();
}

function gallery(g,enemy,x,y,z,r,h,n,low){
  const {ridge,deep,gold,white}=livery(enemy);
  g.push({x,y,z});
  g.mat('rock','#eed9aa').cyl(0,-.09,0,r*1.08,r,.103,{seg:2*n});
  ring(g,.018,r*1.033,.029,gold,2*n);
  g.mat('planks',deep).cyl(0,0,0,r*.85,r*.85,h,{seg:2*n});
  for(let i=0;i<n;i++){
    g.push({ry:TAU*i/n});
    const half=Math.tan(Math.PI/n)*r*.88;
    g.mat('wood',ink).box(0,0,r*.88,half*2,h,.046);
    g.mat('glass',white).box(0,h*.14,r*.911,half*1.55,h*.68,.032);
    g.mat('wood','#633725').box(half,0,r*.91,.057,h,.087);
    for(const side of [-1,1]){
      const a=V(0,h*.92,r*.99),b=V(side*half,h*.59,r*.99);
      g.mat('copper',ridge).beam(a,b,.043,.054);
      if(!low)pole(g,V(0,h*.156,r*.962),V(side*half*.7,h*.52,r*.962),.009,gold);
    }
    g.mat('iron',ink).box(0,.03,r*.958,.017,h*.76,.012);
    if(!low)beading(g,half,.051,r*.987,.027,gold);
    g.pop();
  }
  g.pop();
}

function castle(kind,enemy,low){
  const g=new Geo(3411);g.stage(4);
  const {gold,silk,accent,deep,white,ridge}=livery(enemy);
  if(kind==='bastion'){
    gallery(g,enemy,0,4.35,0,.529,.24,10,low);
    spire(g,enemy,0,4.58,0,.79,1.6,{low,lean:enemy?-.057:.045});
    pennon(g,enemy,enemy?-.057:.045,6.25,0,.94,.31);
    for(const a of [-1.19,0,1.19,Math.PI]){
      g.push({ry:a});
      g.mat('rock','#efd8ac').cyl(0,3.397,.914,.142,.04,.281,{seg:7});
      g.mat('plaster','#f9dfb6').cyl(0,3.678,.914,.144,.145,.296,{seg:8});
      g.mat('glass',white).box(0,3.747,1.055,.075,.139,.018);
      g.mat('copper',ridge).cone(0,3.968,.914,.184,.385,{seg:8});
      ringAt(g,0,3.965,.914,.175,.016,gold);
      beading(g,0,4.348,.914,.032,gold);
      g.pop();
    }
    // One uninterrupted house colour on the drum, flanked by two narrow falls.
    drape(g,enemy,0,3.316,.907,.56,1.05,low);
    for(const k of [-1,1]){
      g.push({ry:k*.926});
      drape(g,enemy,0,3.269,.907,.283,1.25,true);
      g.pop();
    }
    for(const h of [.38,1.99,3.299])ring(g,h,h<2?.932:.893,.025,h<1?'#785534':gold,32);
    if(!low)for(const k of [-1,1]){
      g.push({ry:k*.84});ivy(g,0,.022,.944,'f',.46,.97);g.pop();
    }
  }else if(kind==='walltower'){
    spire(g,enemy,0,3.46,0,.684,.963,{square:true,low,copper:!enemy});
    pennon(g,enemy,0,4.52,0,.62,.26,false);
    // Project the watch fire clear of the crenellations on a stone shelf.
    g.mat('rock','#ead3ac').box(0,2.842,.664,.296,.051,.354);
    for(const s of [-1,1]){
      g.mat('iron',ink).beam(V(s*.081,2.672,.512),V(s*.087,2.855,.801),.035,.034);
      beading(g,s*.109,2.861,.838,.023,gold);
    }
    for(const k of [-1,1]){
      for(const j of [-1,1]){
        const x=k*.417,z=j*.417;
        edge(g,gold).cyl(x,3.278,z,.067,.043,.119,{seg:6});
        pole(g,V(x,3.327,z),V(.663*k,3.423,.663*j),.019,gold);
      }
      drape(g,enemy,k*.34,2.819,.571,.231,1.047,true);
    }
    badge(g,enemy,0,2.665,.566,.13,true,true);
  }else if(kind==='gate'){
    for(const k of [-1,1]){
      g.mat('rock','#ccae83').cyl(k*.424,2.26,0,.125,.141,.378,{seg:8});
      edge(g,gold).cyl(k*.424,2.456,0,.147,.14,.065,{seg:8});
      g.mat('slate',ridge).cone(k*.424,2.596,0,.182,.354,{seg:8});
      beading(g,k*.424,2.964,0,.051,gold);
      drape(g,enemy,k*.394,2.037,.477,.216,.838,true);
      for(const side of [-1,1]){
        const a=V(k*.42,.736,side*.441),b=V(k*.412,.977,side*.658);
        g.mat('iron',ink).rod(a,b,.033,.026,{seg:7});
        g.mat('brass',gold).cyl(b.x,.933,b.z,.118,.064,.101,{seg:9});
        g.mat('glow','#ffce73').cyl(b.x,1.022,b.z,.075,.082,.167,{seg:6});
        g.mat('iron',ink).cyl(b.x,1.183,b.z,.108,.096,.027,{seg:6});
        g.mat('copper',ridge).cone(b.x,1.201,b.z,.119,.094,{seg:6});
        beading(g,b.x,1.302,b.z,.024,gold);
        if(!low)for(let q=0;q<6;q++){
          const theta=TAU*q/6;
          const dx=Math.sin(theta),dz=Math.cos(theta);
          pole(g,V(b.x+.078*dx,1.022,b.z+.078*dz),V(b.x+.085*dx,1.194,b.z+.085*dz),.0095,gold);
        }
      }
    }
    badge(g,enemy,0,1.805,.52,.181,true,low);
    pennon(g,enemy,0,2.213,0,.743,.12);
    for(let i=0;i<15;i++){
      const a=Math.PI*(i+.5)/15;
      beading(g,.342*Math.cos(a),.73+.323*Math.sin(a),.484,i===7?.037:.018,gold);
    }
  }else if(kind==='keep'){
    donjon(g,livery(enemy),low);
    // A steep helm over the main hall and a lopsided group of lookouts.
    spire(g,enemy,.05,5,-.2,.681,1.33,{square:true,low});
    gallery(g,enemy,-.89,5.584,.64,.296,.224,8,low);
    spire(g,enemy,-.89,5.798,.64,.444,1.353,{copper:!enemy,low,lean:-.052});
    pennon(g,enemy,-.942,7.245,.64,1.284,.23);
    gallery(g,enemy,.89,5.133,-1.04,.292,.443,8,low);
    spire(g,enemy,.89,5.558,-1.04,.382,.912,{low});
    pennon(g,enemy,.89,6.545,-1.04,.654,.33,false);
    for(const k of [-1,1]){
      drape(g,enemy,k*.887,2.704,1.132,.358,1.492,low);
      drape(g,enemy,k*.56,4.38,.703,.247,1.17,true);
      g.mat('planks',deep).box(.477*k,.76,1.38,.072,.995,.088);
      edge(g,gold).cone(.477*k,1.744,1.38,.084,.183,{seg:8});
      for(const y of [.765,1.63])edge(g,gold).box(k*.477,y,1.38,.103,.052,.111);
    }
    badge(g,enemy,0,3.749,.766,.32,true,low);
    badge(g,enemy,0,1.496,1.419,.226,true,low);
    for(let i=-6;i<=6;i++){
      const a=i*.218;
      g.mat('rock',i%2?'#cfaa78':'#f0d6a0').box(.314*Math.sin(a),.802+.278*Math.cos(a),1.345,.08,.148,.079,{rz:-a});
    }
    g.stage(5);
    for(const side of [-1,1]){
      if(!low)ivy(g,side*.825,.031,1.084,'f',.32,1.201);
      g.push({x:side*.89,z:side>0?.64:-1.035,ry:side*HP});
      drape(g,enemy,0,2.378,side>0?.446:.404,.235,1.121,true);
      g.pop();
    }
    g.push({z:-1.27,ry:Math.PI});
    drape(g,enemy,0,1.776,.068,.49,1.267,low);
    g.pop();
  }
  return g.build();
}
export const crownKinds=new Set(['keep','bastion','walltower','gate']);
export const crown=(kind,enemy,low)=>crownKinds.has(kind)?castle(kind,enemy,low):[];
function ringAt(g,x,y,z,r,t,c){
  g.push({x,z});ring(g,y,r,t,c,10);g.pop();
}
