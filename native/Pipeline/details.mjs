// Extra close-up geometry for the desktop version. All distances are in tiles
// for architecture, and local skeleton metres for costume and harness pieces.
import {Geo,V} from '../../src/geo.js';
import {awning,crate,barrel,shade,windowAt,flowerBox,chimney,HP,TAU} from '../../src/kit.js';
import {outfitting} from './argosy.mjs';
import {crownKinds} from './regalia.mjs';
import {BUILDINGS} from '../../src/world.js';
const oak='#73462a',edging='#edb653',green='#287662',red='#ab3526',blue='#275791',ivory='#ffdd9c';
const gold=(g)=>g.mat('brass',edging);
const stitch=(g,a,b,width=.005)=>gold(g).rod(a,b,width,width,{seg:5});

function garland(g,a,b,count,stripe) {
  const at=t=>a.clone().lerp(b,t).add(V(0,-.17*Math.sin(Math.PI*t),.024*Math.sin(5*t)));
  for(let i=0;i<count;i++) {
    const u=i/count,v=(i+1)/count,m=at((u+v)*.5);
    g.mat('rope',oak).rod(at(u),at(v),.004,.004,{seg:4});
    const tip=m.clone().add(V(.04,-.165,.06+.048*Math.sin(i*2)));
    g.mat('flag',[stripe,ivory,red,green][i%4]).poly([at(u+.009),at(v-.009),tip]);
    gold(g).sphere(tip.x,tip.y,tip.z,.009,{seg:5,rings:4});
  }
}
function planter(g,x,z,w,flowers) {
  g.push({x,z});
  g.mat('planks',oak).box(0,.015,0,w,.12,.15);
  for(let i=0;i<4;i++)g.mat('iron','#4e3e31').box((i/3-.5)*(w-.035),.019,0,.018,.12,.158);
  for(let i=0;i<Math.floor(w*23);i++){
    const px=(g.rng()-.5)*(w-.04),pz=(g.rng()-.5)*.113;
    const y=.178+g.rng()*.12;
    g.mat('leaves','#456423').rod(V(px,.12,pz),V(px+.008,y,pz),.004,.002,{seg:4});
    for(let j=0;j<4;j++){
      const a=i*12+j*2.4,h=.139+j*.013;
      const d=V(Math.cos(a),0,Math.sin(a)),o=V(px,h,pz);
      const m=o.clone().addScaledVector(d,.048).add(V(0,.022,0)),s=V(d.z*.018,0,-d.x*.018);
      g.mat('leaves',j%2?'#729639':'#3e7238').poly([o,m.clone().add(s),o.clone().addScaledVector(d,.076),m.clone().sub(s)]);
    }
    const petal=flowers[i%flowers.length];
    for(let j=0;j<5;j++) {
      const a=j*TAU/5;
      g.mat('fabric',petal).sphere(px+.015*Math.sin(a),y+.015*Math.cos(a),pz,.012,{sz:.58,seg:5,rings:3});
    }
    gold(g).sphere(px,y,pz+.008,.01,{seg:5,rings:4});
  }
  g.pop();
}
function arch(g,x,y,z,r,col) {
  for(let i=0;i<17;i++){
    const a=Math.PI*(i+.5)/17;
    g.mat(i===8?'brass':'paint',i===8?edging:col)
      .box(x+r*Math.cos(a),y+r*Math.sin(a),z,.078,.068,.062,{rz:a,skin:'z+'});
  }
}
function roofLight(g,x,y,z,stripe) {
  g.push({x,y,z});
  g.mat('plaster','#f2daaa').box(0,0,0,.39,.225,.36);
  windowAt(g,0,.026,.187,'f',.156,.158,{shutter:stripe});
  for(const k of [-1,1]){
    g.mat('wood',oak).box(.176*k,0,.185,.029,.26,.034);
    g.mat('plaster','#ffedc2').poly([V(0,.222,.18),V(k*.19,.222,.18),V(0,.415,.18)]);
    for(let j=0;j<4;j++){
      const f=(j+.5)/4;
      g.mat('copper',shade('#386e6b',1+g.rng()*.35)).box(k*f*.24,.415-.212*f,.033,.112,.033,.483,{rz:-k*.74});
    }
    gold(g).beam(V(0,.445,.279),V(k*.26,.206,.279),.022,.023);
  }
  gold(g).sphere(0,.464,.274,.035,{seg:10});
  g.pop();
}
function sign(g,x,y,z,color,index){
  g.push({x,y,z});
  const iron='#423738';
  g.mat('iron',iron).rod(V(0,-y,0),V(0,.08,0),.019,.016,{seg:7});
  gold(g).sphere(0,.09,0,.035,{seg:9});
  g.mat('iron',iron).beam(V(0,0,0),V(.39,0,0),.018,.022);
  g.beam(V(0,-.102,0),V(.131,0,0),.012,.012);
  for(const p of [.16,.29])g.rod(V(p,0,0),V(p,-.13,0),.005);
  g.mat('paint',color).cyl(0,0,0,.148,.148,.026,{x:.222,y:-.216,z:0,rx:HP,seg:14});
  gold(g).torus(.222,-.216,.022,.141,.013,{seg:18});
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    gold(g).sphere(.222+.111*Math.cos(a),-.216+.111*Math.sin(a),.029,.009,{seg:5});
  }
  // Paired wheat stalks for food, crossed hammers for industry.
  for(const k of [-1,1]){
    if(index===0){
      stitch(g,V(.222,-.305,.037),V(.222+k*.05,-.143,.037),.006);
      for(let j=0;j<4;j++)gold(g).sphere(.222+k*(.028+.008*j),-.231+.024*j,.04,.016,{sy:1.55,rz:-k*.42,seg:6});
    }else{
      stitch(g,V(.222+k*.065,-.28,.034),V(.222-k*.06,-.15,.034),.008);
      gold(g).box(.222-k*.05,-.17,.034,.084,.029,.017,{rz:k*.75});
    }
  }
  g.pop();
}
export function additions(kind,enemy=false){
  const d=BUILDINGS[kind];
  if(crownKinds.has(kind))return [];
  if(!d||d.ring||d.keep)return [];
  const g=new Geo(877+kind.length*7);g.stage(5);
  const food=['mill','bakery','farm','butcher','inn','vineyard','pigfarm','fishery'].includes(kind);
  const color=food?red:kind==='storehouse'?green:blue;
  if(kind==='storehouse'){
    roofLight(g,.71,1.514,.695,green);
    roofLight(g,-.71,1.514,.695,green);
    arch(g,0,.356,.829,.364,'#ebc48d');
    for(const k of [-1,1]) {
      g.mat('wood',oak).beam(V(1.08*k,.775,.89),V(1.08*k,1.65,.89),.045,.045);
      gold(g).sphere(1.08*k,1.67,.89,.048,{seg:9});
      garland(g,V(k*1.08,1.52,.93),V(k*.18,1.66,1.24),6,green);
    }
    awning(g,-.768,.764,.798,'f',.697,.507,{stripe:green,drop:.113});
    for(let i=0;i<9;i++)g.mat('fabric',i%2?green:ivory).sphere(-1.075+i*.077,.642,1.302,.043,{sy:1.38,sz:.22,seg:9,rings:6});
    planter(g,.82,1.37,.723,['#e4482f','#ffcb45','#f6e7c4']);
    planter(g,-.756,1.39,.64,['#e94b29','#eca142','#fffcdd']);
    barrel(g,-1.137,0,1.225,{s:1.2});
  }else if(kind==='inn'){
    roofLight(g,-.692,1.358,.183,red);
    roofLight(g,.692,1.358,.183,red);
    garland(g,V(-1.14,1.25,.594),V(1.14,1.24,.594),14,red);
  }else if(kind==='school'){
    garland(g,V(-1,.81,.45),V(1,.81,.45),12,blue);
  }else if(kind==='market'){
    for(const k of [-1,1]) {
      g.mat('wood',oak).rod(V(1.28*k,0,1.266),V(1.28*k,1.48,1.266),.026,.021);
      gold(g).sphere(1.28*k,1.49,1.266,.04,{seg:10});
    }
    garland(g,V(-1.28,1.42,1.266),V(1.28,1.42,1.266),16,green);
  }
  if(!['palace','market','chapel','watchtower','barracks'].includes(kind)){
    if(kind!=='storehouse')planter(g,d.w*.5-.267,d.h*.5-.09,.416,food?['#ff5d23','#f6c924','#fff4b8']:['#7e5ecf','#fff1e0','#ffb141']);
    if(['quarry','tannery','armorshop','weaponshop','vineyard','butcher','armorsmith','siegeshop'].includes(kind))sign(g,-d.w*.5+.074,.933,d.h*.5-.127,color,food?0:1);
  }
  return g.build();
}

export function shipDetails(kind){
  const g=new Geo(918),large=kind==='ship';
  if(large){
    cog(g);outfitting(g);
  }else{
    for(const k of [-1,1]){
      for(let i=-8;i<8;i++){
        const at=j=>V(k*.802*Math.sqrt(1-(j/9)**2),.67+.12*(j/8)**2,j*.265);
        g.mat('paint',green).beam(at(i),at(i+1),.042,.116);
        stitch(g,at(i).add(V(0,.06,0)),at(i+1).add(V(0,.06,0)),.018);
      }
      g.mat('wood',oak).rod(V(.37*k,.63,-1.6),V(.66*k,.97,1.46),.04,.037);
      g.mat('planks','#c69a4d').box(.694*k,.97,1.69,.172,.062,.66);
    }
    barrel(g,.24,.74,-.63,{s:1.85});
    crate(g,-.22,.71,-.3,{s:1.72});
    for(let i=0;i<5;i++)g.mat('rope','#e1b66b').torus(-.2,.81+i*.03,.64,.23,.021,{rx:HP,seg:20});
  }
  return g.build();
}

// The royal cog. Each strake follows the same curved frame, with a projecting
// lip along its underside. All fittings are in the ship's moving local frame.
function cog(g){
  const navy='#174572', tar='#392119', hemp='#b39464', gilt='#f7bc4f';
  const beam=(a,b,r,material='rope',color=hemp)=>g.mat(material,color).rod(a,b,r,r,{seg:7});
  const rail=(a,b,r=.048)=>beam(a,b,r,'brass',gilt);
  const profile=(s,t,h,lip=0)=>{
    const rise=t*t*(.83+.44*t);
    return V(s*((.13+2.13*Math.pow(1-Math.pow(Math.abs(t),2.75),.68))*(.58+.42*Math.sin(h*1.81))+lip),
      -1.17+h*(3.07+rise),t*(6.86+.6*h));
  };
  for(let i=-24;i<24;i++){
    const a=i/24,b=(i+1)/24;
    const plank=j=>['#784328','#8e5432','#754327','#965633'][(j+Math.floor((i+24)/6))%4];
    for(const s of [-1,1]){
      for(let j=0;j<12;j++){
        const h=j/12,k=(j+1)/12;
        const A=profile(s,a,h,.038),B=profile(s,b,h,.038),C=profile(s,b,k),D=profile(s,a,k);
        g.mat(j>=10?'paint':'planks',j>=10?navy:j===6?tar:plank(j)).poly([A,B,C,D]);
        g.mat('wood',tar).poly([A,profile(s,a,h),profile(s,b,h),B]);
        if(j>=5&&i%2===0)gold(g).sphere(A.x,A.y+.075,A.z,.026,{seg:5,rings:3});
      }
      for(const h of [.55,.81,1])rail(profile(s,a,h,.042),profile(s,b,h,.042),h===1?.075:.031);
      const A=profile(s,a,1),B=profile(s,b,1);
      if(i%2===0)beam(A,A.clone().add(V(0,.46,0)),.058,'wood',oak);
      A.y+=.46;B.y+=.46;rail(A,B);
    }
    g.mat('planks',i%2?'#b9814b':'#bc8a57').poly([profile(-1,a,.91),profile(-1,b,.91),profile(1,b,.91),profile(1,a,.91)]);
  }
  // The strakes do not meet at a knife edge. Close the bow and stern with
  // tapered posts at their real waterlines, and run caps over their heads.
  for(const t of [-1,1]){
    for(let j=0;j<12;j++){
      const h=j/12,k=(j+1)/12;
      g.mat('wood',tar).poly([profile(-1,t,h,.043),profile(1,t,h,.043),profile(1,t,k,.043),profile(-1,t,k,.043)]);
      beam(profile(-1,t,h,.039),profile(-1,t,k,.039),.064,'wood',oak);
      beam(profile(1,t,h,.039),profile(1,t,k,.039),.064,'wood',oak);
    }
    const foot=V(0,-1.164,t*6.89),head=V(0,profile(1,t,1).y+.469,t*7.55);
    beam(foot,head,.124,'wood',tar);
    for(const k of [-1,1])rail(profile(k,t,1),head,.047);
    rail(profile(-1,t,1),profile(1,t,1),.074);
  }
  for(const s of [-1,1]){
    for(let i=-4;i<=4;i++){
      const p=profile(s,i*.09,.88,.12);
      g.push({x:p.x,y:p.y,z:p.z,ry:s*(HP-i*.067)});
      g.mat('paint',i%2?red:navy).cyl(0,0,0,.358,.358,.09,{rx:HP,seg:24});
      gold(g).torus(0,0,.091,.341,.032,{seg:24});
      for(let j=0;j<8;j++){
        const u=j*TAU/8;
        const pt=(a,r)=>V(r*Math.cos(a),r*Math.sin(a),.1);
        gold(g).poly([pt(u-.48,.12),pt(u,.295),pt(u+.48,.12)]);
      }
      gold(g).sphere(0,0,.1,.126,{seg:10});g.pop();
    }
    // Raised stern gallery, with turned balusters and lit cabin windows.
    for(let j=0;j<5;j++){
      const z=-5.94+j*.525;
      g.mat('wood',oak).box(s*1.56,1.99,z,.137,1.42,.51);
      g.mat('glass',ivory).box(s*1.634,2.56,z,.027,.48,.38);
      for(const k of [-1,1])beam(V(s*1.67,2.56,z+k*.19),V(s*1.67,3.04,z-k*.19),.021,'wood',tar);
      g.mat('planks',tar).box(s*1.64,2.23,z+.243,.16,1.25,.084);
    }
    g.mat('paint',navy).box(s*1.71,3.39,-4.9,.11,.34,2.93);
    for(let j=0;j<12;j++){
      const z=-6.32+j*.26;
      beam(V(s*1.71,3.68,z),V(s*1.71,4.09,z),.042,'wood',oak);
    }
    for(const y of [3.4,3.72,4.09])rail(V(s*1.71,y,-6.37),V(s*1.71,y,-3.44));
    gold(g).sphere(s*1.71,4.16,-6.3,.14);
    garland(g,V(s*1.71,4.14,-6.3),V(0,9.93,.1),18,navy);
    for(const z of [-1.4,-.45,.5])beam(V(s*2.19,2,z),V(0,9.8,.1),.024);
    for(let j=0;j<24;j++){
      const t=j/28;
      beam(V(s*2.19,2,-1.4).lerp(V(0,9.8,.1),t),V(s*2.19,2,.5).lerp(V(0,9.8,.1),t),.014);
    }
    for(let i=0;i<3;i++)barrel(g,s*1.37,1.66,-2.9+i*.61,{s:3.4});
  }
  g.mat('planks',tar).box(0,2,-4.91,3.12,1.31,2.61);
  g.mat('planks','#aa7042').box(0,3.29,-4.91,3.6,.15,2.99);
  g.mat('paint',navy).box(0,3.4,-6.35,3.46,.63,.12);
  g.mat('wood',oak).rod(V(0,1,.1),V(0,11.6,.1),.21,.098,{seg:14});
  g.mat('wood',tar).rod(V(0,2,4.94),V(0,4.23,9.69),.146,.078,{seg:10});
  beam(V(0,4.23,9.69),V(0,11.49,.1),.03);
  beam(V(0,3.84,-6.33),V(0,11.49,.1),.028);
  for(let i=0;i<5;i++)gold(g).torus(0,9.94+i*.123,.1,.41+i*.079,.052,{rx:HP,seg:18});
  g.mat('planks',oak).cyl(0,9.94,.1,.41,.72,.52,{seg:18});
  // Brace the yard across the wind so the sail reads from the beach.
  g.push({z:.32,ry:-.51});
  beam(V(-4.53,9.55,0),V(4.53,9.55,0),.106,'wood',oak);
  const cloth=(u,v)=>V(u*(4.03-.35*v),9.47-5.77*v+.58*v*u*u,
    .105+1.67*Math.sin(v*Math.PI*.88)*(1-.64*u*u)+.083*Math.sin(34*u+v*2)*v);
  for(let i=0;i<44;i++)for(let j=0;j<24;j++){
    const u=i/22-1,h=j/24,v=(i+1)/22-1,k=(j+1)/24;
    const color=j===0||j===23||i===0||i===43?gilt:Math.floor(i/4)%2?navy:'#fff3cf';
    g.mat('sail',color).poly([cloth(u,h),cloth(u,k),cloth(v,k),cloth(v,h)]);
    if(i%4===0)beam(cloth(u,h),cloth(u,k),.016);
    if(j===23)beam(cloth(u,k),cloth(v,k),.035);
  }
  // A scalloped sun embroidered onto the curved sail, with a gilt compass rose.
  for(const side of [-1,1]){
    for(let band=0;band<5;band++){
      for(let i=0;i<64;i++){
        const pt=(j,b)=>{
          const a=j*TAU/64;
          const r=[0,.083,j%8===0?.234:j%4===0?.19:.119,.251,.269,.285+.011*Math.cos(a*16)][b];
          return cloth(.721*r*Math.cos(a),.48+r*Math.sin(a)).add(V(0,0,.043*side));
        };
        const pts=[pt(i,band),pt(i,band+1),pt(i+1,band+1)];
        if(band)pts.push(pt(i+1,band));
        g.mat('sail',[ivory,gilt,red,ivory,gilt][band]).poly(pts);
      }
    }
  }
  for(const s of [-1,1]){
    beam(V(4.3*s,9.55,0),V(0,11.17,-.25),.026);
    beam(cloth(s,1),V(s*1.73,2.25,2.1),.031);
  }
  g.pop();
  gold(g).sphere(0,11.69,.1,.159);
}
