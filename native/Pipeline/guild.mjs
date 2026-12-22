// Trade landmarks and machines. Larger forms carry at the strategy camera.
// The small fittings (bell clapper, lashings, quill barbs) appear on approach.
import {Geo,V} from '../../src/geo.js';
import {HP,TAU,ST,shade,barrel,crate,ivy} from '../../src/kit.js';
import {livery,badge,spire,drape,pennon} from './regalia.mjs';

const gold='#ffbf49',amber='#e78128',bronze='#bb6324',pine='#165850',wine='#a11e39',
  butter='#ffebba',tar='#3b2220',oat='#ffd688',iron='#312538',oak='#824226',sea='#176479';
const gilt=g=>g.mat('brass',gold);
const link=(g,a,b,r,c=gold,key='brass',n=6)=>g.mat(key,c).rod(a,b,r,r,{seg:n});
const pearl=(g,x,y,z,r,c=gold,key='brass')=>g.mat(key,c).sphere(x,y,z,r,{seg:8,rings:5});
const hoop=(g,x,y,z,r,w,c=gold,h=false)=>g.mat('brass',c).torus(x,y,z,r,w,{seg:16,tubeSeg:5,rx:h?HP:0});
export const profile={
  school:2.85,storehouse:3.44,inn:2.94,bakery:2.08,mill:3.55,market:2.69,watchtower:4.48,
  barracks:3.97,townhall:3.98,chapel:2.92,palace:4.46,farm:2.04,stables:1.91,
  woodcutter:1.94,fishery:1.76,armorsmith:1.98,weaponsmith:2.15
};
function lanthorn(g,x,y,z,s=1){
  g.push({x,y,z,s});
  g.mat('iron',iron).cyl(0,-.191,0,.079,.042,.045,{seg:6});
  g.mat('glass',butter).cyl(0,-.15,0,.073,.062,.143,{seg:6});
  gilt(g).cyl(0,-.017,0,.022,.095,.06,{seg:6});
  hoop(g,0,.061,0,.021,.006);
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    link(g,V(.061*Math.sin(a),-.16,.061*Math.cos(a)),V(.074*Math.sin(a),0,.074*Math.cos(a)),.005,iron,'iron',4);
  }
  g.pop();
}
function awning(g,x,y,z,w,d,colors,far,n=9){
  // Deep striped canvas. A weighted scallop hangs from each coloured panel.
  g.push({x,y,z});
  const at=(u,v)=>V(w*(u-.5),-(.105*v+.065*Math.sin(Math.PI*v))+.02*(2*u-1)**2,d*v);
  for(let j=0;j<n;j++){
    const c=colors[j%colors.length],a=j/n,b=(j+1)/n;
    const parts=far?2:5;
    for(let k=0;k<parts;k++){
      const v=k/parts,t=(k+1)/parts;
      g.mat('fabric',c).poly([at(a,v),at(a,t),at(b,t),at(b,v)]);
    }
    const edge=(u)=>at((j+u)/n,1).add(V(0,-.055-.059*Math.sin(Math.PI*u),.01));
    for(let k=0;k<parts;k++){
      const u=k/parts,v=(k+1)/parts;
      g.mat('fabric',c).poly([at((j+u)/n,1),edge(u),edge(v),at((j+v)/n,1)]);
      if(!far)link(g,edge(u),edge(v),.005,oat,'paint',4);
    }
  }
  for(const s of [-1,1]){
    const px=s*(w*.5-.023);
    g.mat('wood',oak).beam(V(px,-.381,0),V(px,-.116,d),.027,.031);
    pearl(g,px,-.091,d,.027);
  }
  link(g,at(0,1),at(1,1),.015,tar,'wood');
  g.pop();
}
function pavilion(g,far){
  const n=16,m=far?3:8,columns=far?2:4;
  g.push({z:-.2});
  const curve=(j,t,side)=>{
    const theta=(j+side)*TAU/n;
    const fold=Math.sin(Math.PI*side);
    const r=(.04+.996*(.57*t+.43*t*t))*(1+.03*fold);
    return V(r*Math.sin(theta),2.094-1.33*t+.458*t*t+fold*(.046*t-.037*t*t*t),r*Math.cos(theta));
  };
  for(let j=0;j<n;j++){
    const c=[wine,butter,'#dd422b',oat][j%4];
    for(let k=0;k<m;k++){
      const a=k/m,b=(k+1)/m;
      for(let i=0;i<columns;i++){
        const u=i/columns,v=(i+1)/columns;
        g.mat('fabric',c).poly([curve(j,a,u),curve(j,b,u),curve(j,b,v),curve(j,a,v)]);
      }
      if(!far||j%2===0)link(g,curve(j,a,0),curve(j,b,0),.008,gold,'paint',4);
    }
    const skirt=u=>curve(j,1,u).add(V(0,-.09-.132*Math.pow(Math.sin(Math.PI*u),.7),0));
    for(let i=0;i<columns;i++){
      const u=i/columns,v=(i+1)/columns;
      g.mat('fabric',c).poly([curve(j,1,u),skirt(u),skirt(v),curve(j,1,v)]);
      if(!far)link(g,skirt(u),skirt(v),.012);
    }
    const a=curve(j,1,0),b=curve(j,1,1);
    link(g,a,b,.021,bronze);
    if(j%2===0){
      g.mat('wood',tar).beam(V(0,.978,0),a,.027,.033);
      pearl(g,a.x,a.y-.083,a.z,.047);
    }
    if(!far&&j%4===0)lanthorn(g,a.x,a.y-.172,a.z,.71);
  }
  gilt(g).cyl(0,1.987,0,.072,.157,.156,{seg:16});
  pearl(g,0,2.169,0,.097);
  pennon(g,false,0,2.199,0,.587,.49,true,{...livery(false),silk:wine,accent:amber});
  for(const s of [-1,1])for(const t of [-1,1]){
    link(g,V(.315*s,.766,.315*t),V(.735*s,1.21,.735*t),.022,oak,'wood');
    g.mat('enamel',pine).box(.315*s,.57,.315*t,.114,.264,.114);
    if(!far)hoop(g,.315*s,.735,.315*t,.073,.012,gold,true);
  }
  g.pop();
}
function wheel(g){
  // Four broad, bellied sails set at a pitch. Painted tips make the motion
  // evident even when the diameter is only a few dozen pixels.
  for(let arm=0;arm<4;arm++){
    g.push({rz:arm*HP+.44});
    g.mat('wood',tar).box(0,.042,0,.064,1.11,.073);
    g.push({ry:-.24});
    const cloth=(u,v)=>V(-.055+u*(.245+.124*v)+v*.051,.218+v*.887-.031*u*u,
                         .023+.068*Math.sin(Math.PI*u)*(.36+.64*v)+.016*Math.sin(TAU*v+.42)*u);
    for(let j=0;j<12;j++){
      for(let i=0;i<5;i++){
        const u=i/5,v=(i+1)/5,t=j/12,T=(j+1)/12;
        const c=j===11||j===9||i===0?wine:j===10?amber:i===4?'#edb34e':butter;
        g.mat('fabric',c).poly([cloth(u,t),cloth(v,t),cloth(v,T),cloth(u,T)]);
      }
      if(j%2===0)link(g,cloth(0,j/12).add(V(0,0,-.036)),cloth(1,j/12).add(V(0,0,-.031)),.012,oak,'wood');
      link(g,cloth(1,j/12),cloth(1,(j+1)/12),.009,bronze);
    }
    link(g,V(-.018,1.087,0),cloth(1,1),.017,tar,'wood');
    link(g,V(.003,.139,.009),cloth(1,0),.011,tar,'wood');
    pearl(g,0,1.154,0,.039);g.pop().pop();
  }
  g.mat('wood',oak).cyl(0,0,0,.131,.112,.177,{rx:HP,y:0,seg:16});
  badge(g,false,0,0,.101,.129,false);
}
function book(g,x,y,z,s,far){
  g.push({x,y,z,s,rx:-.12});
  for(const k of [-1,1]){
    g.push({rz:-k*.129,ry:k*.29});
    g.mat('enamel',wine).box(k*.54,-.51,0,1.08,1.14,.18);
    g.mat('enamel',butter).box(k*.485,-.405,.134,.935,.96,.15);
    if(!far){
      link(g,V(k*.076,.56,.211),V(k*.952,.56,.211),.028);
      for(let j=0;j<5;j++)g.mat('paint',j===0?wine:oak).box(k*.465,.352-j*.137,.216,j===4?.51:.649,j===0?.067:.034,.022);
    }
    g.pop();
  }
  g.mat('brass',gold).box(0,-.512,.185,.053,1.058,.064);
  g.mat('enamel',wine).box(.167,-.739,.149,.131,.47,.051,{rz:.13});
  g.pop();
}
function quill(g,x,y,z,s,c,far) {
  g.push({x,y,z,s,rz:-.543});
  for(const side of [-1,1]){
    const M=far?4:13;
    const core=t=>V(.32*t*t,1.48*t,.042*t);
    const edge=t=>core(t).add(V(side*(side<0?.243:.159)*Math.sin(Math.PI*t)**.68,.13*(1-t),-.072*Math.sin(Math.PI*t)));
    for(let j=0;j<M;j++){
      const a=j/M,b=(j+1)/M;
      g.mat('enamel',side===1?c:butter).poly([core(a),edge(a+.026),edge(b),core(b)]);
    }
  }
  link(g,V(-.05,-.416,0),V(.047,.684,.045),.028,amber);
  link(g,V(.047,.684,.045),V(.292,1.442,.064),.018,amber);g.pop();
}
function facade(g,x,y,z,w,h,color,far){
  // A projecting, plastered dormer with turned corbels and swept bargeboards.
  g.push({x,y,z});
  g.mat('plaster','#ffe2a8').box(0,0,-.21,w,h*.6,.426);
  for(const k of [-1,1]){
    g.mat('plaster','#fff0cf').poly([V(0,h*.598,.004),V(k*w*.498,h*.598,.004),V(0,h,.004)]);
    g.mat('wood',oak).beam(V(k*w*.476,-.173,-.014),V(k*w*.476,h*.603,-.014),.05,.064);
    g.mat('wood',tar).beam(V(k*w*.475,-.152,-.014),V(k*w*.318,.015,.039),.038,.046);
    for(let j=0;j<5;j++){
      const at=(t,z)=>V(k*w*.617*t,h*(1.017-.629*t+.161*t*t)-z*.107,z);
      const a=j/5,b=(j+1)/5;
      g.mat('glaze',shade(color,1.18-.084*(j%3))).poly([at(a,.094),at(b,.094),at(b,-.51),at(a,-.51)]);
      g.mat('wood',tar).beam(at(a,.092),at(b,.092),.057,.061);
      if(!far)link(g,at(a,.127),at(b,.127),.013);
    }
    pearl(g,k*w*.618,h*.54,.091,.038);
  }
  g.mat('wood',oak).box(0,-.041,.021,w+.095,.067,.092);
  gilt(g).box(0,.015,.069,w+.105,.016,.024);pearl(g,0,h*1.04,.106,.051);
  g.pop();
}

// Each sign hangs by two black links from a cast bracket. The low pivots sit
// just above eye height so that a villager can pass beneath the sign.
const signs={
  inn:[.935,1.325,1.225,1.1,'mug'],bakery:[-.633,1.216,.838,.944,'pretzel'],
  farm:[1.258,1.207,.819,.84,'wheat'],woodcutter:[.685,1.169,.826,.884,'axes'],
  sawmill:[-1.203,1.23,.819,.91,'axes'],weaponsmith:[-.711,1.28,.821,1,'anvil'],
  stables:[-1.184,1.179,.829,.94,'shoe'],fishery:[-.638,1.125,.764,.89,'fish'],
  mint:[-.709,1.249,.829,.97,'coin'],smelter:[-.723,1.239,.835,.96,'anvil'],
  pigfarm:[1.17,1.202,.843,.91,'pig'],coalmine:[.68,1.17,.801,.93,'pick'],
  goldmine:[.68,1.17,.805,.92,'pick'],ironmine:[-.699,1.214,.794,.92,'pick']
};
function bracket(g,[x,y,z,s]){
  const k=x<0?-1:1,px=x+k*.218*s;
  g.mat('wood',oak).rod(V(px,.006,z),V(px,y+.087,z),.036,.022,{seg:8});
  for(const h of [.084,y-.25,y+.039])hoop(g,px,h,z,.035,.008,gold,true);
  pearl(g,px,y+.091,z,.045);
  link(g,V(px,y,z),V(x-k*.209*s,y,z),.018,iron,'iron');
  link(g,V(px,y-.203,z),V(x-k*.041*s,y,z),.012,iron,'iron');
  hoop(g,px-k*.083,y-.058,z,.054,.009,bronze);
  pearl(g,x-k*.221*s,y,z,.03);
}
function swingingSign(g,kind,scale){
  g.push({s:scale});
  for(const k of [-1,1]){
    link(g,V(k*.094,0,0),V(k*.082,-.196,0),.007,iron,'iron');
    hoop(g,k*.094,-.04,0,.021,.006,bronze);
  }
  g.push({y:-.302,ry:.093,rz:-.091});
  if(kind==='mug'){
    g.mat('wood',oak).lathe(0,-.174,0,[[.111,0],[.14,.03],[.147,.198],[.134,.289],[.108,.29]],{seg:16});
    for(const y of [-.146,-.097,.064,.097])hoop(g,0,y,0,.141,.015,gold,true);
    for(let i=0;i<12;i++){
      const a=i*TAU/12;
      link(g,V(.144*Math.sin(a),-.097,.144*Math.cos(a)),V(.144*Math.sin(a),.075,.144*Math.cos(a)),.009,tar,'wood');
    }
    hoop(g,.153,-.03,0,.091,.023);
    for(let j=0;j<13;j++){
      const a=j*2.4,r=.117*Math.sqrt(j/13);
      pearl(g,Math.cos(a)*r,.118+.039*g.rng(),Math.sin(a)*r,.066,'#fff2d5','fabric');
    }
    for(let i=0;i<3;i++)pearl(g,-.067,.124-.039*i,.141,.048-i*.009,'#fff3d9','fabric');
  }else if(kind==='pretzel'){
    const at=t=>V(.176*Math.sin(t)*(.93-.18*Math.cos(3*t)),.068*Math.cos(2*t)-.079*Math.cos(t),.047*Math.sin(2*t));
    for(let i=0;i<48;i++){
      const a=at(TAU*i/48),b=at(TAU*(i+1)/48);
      link(g,a,b,.044,i%5===0?'#ea8729':'#df7322','glaze',9);
      if(i%3===0)pearl(g,a.x,a.y,a.z+.042,.009,butter,'enamel');
    }
  }else if(kind==='fish'){
    g.mat('enamel',sea).sphere(.034,0,0,.114,{sx:1.69,sz:.42,seg:14});
    g.mat('enamel',butter).sphere(.033,-.042,.01,.091,{sx:1.79,sz:.44,sy:.76});
    for(const s of [-1,1]){
      g.mat('enamel',gold).poly([V(-.099,0,0),V(-.24,s*.127,0),V(-.208,0,0)]);
      pearl(g,.141,.026,.039*s,.029,butter);pearl(g,.148,.026,.061*s,.015,iron,'enamel');
    }
    for(let i=0;i<3;i++)hoop(g,.041-.041*i,.008,.036,.023,.007);
  }else if(kind==='anvil'){
    g.mat('iron','#49546a').lathe(0,-.156,0,[[.147,0],[.131,.048],[.07,.082],[.12,.158]],{seg:6});
    g.mat('iron','#708191').box(-.012,-.002,0,.281,.088,.126);
    g.mat('iron','#bbccd5').rod(V(.104,.047,0),V(.237,.076,0),.066,.015);
    gilt(g).box(-.017,.078,0,.303,.019,.134);
    link(g,V(-.153,.001,.081),V(.098,.17,.081),.014,oak,'wood');
    gilt(g).box(.073,.096,.082,.063,.14,.081,{rz:.55});
  }else if(kind==='shoe'){
    for(let j=0;j<18;j++){
      const pt=i=>V(.143*Math.sin(i*.256-2.305),-.164*Math.cos(i*.256-2.305),.015);
      link(g,pt(j),pt(j+1),.043);
      if(j%3===1){const a=pt(j);pearl(g,a.x,a.y,.055,.013,iron,'iron');}
    }
  }else if(kind==='coin'){
    badge(g,false,0,0,.014,.184,false,true);
    g.push({ry:Math.PI});badge(g,false,0,0,.014,.184,false,true);g.pop();
  }else if(kind==='wheat'){
    for(const k of [-1,0,1]){
      g.push({y:-.182,rz:k*.436});
      link(g,V(0,0,0),V(0,.393,0),.015);
      for(let i=0;i<8;i++){
        const s=i%2?1:-1;
        gilt(g).sphere(s*.027,.148+i*.03,0,.027,{sy:1.86,rz:-s*.61,seg:7,rings:5});
      }
      g.pop();
    }
    g.mat('enamel',wine).box(0,-.092,.026,.148,.052,.05);
  }else if(kind==='pig'){
    const coral='#f68165';
    g.mat('enamel',coral).sphere(-.021,0,0,.118,{sx:1.41,seg:10});
    pearl(g,.112,.029,0,.086,'#ffae8c','enamel');
    g.mat('enamel',wine).box(.193,.004,0,.05,.059,.069,{rz:.133});
    for(const k of [-1,1]){
      g.mat('enamel',coral).box(k*.101,-.146,0,.038,.088,.061);
      pearl(g,.136,.046,k*.076,.012,iron,'iron');
      g.mat('enamel',wine).cone(.094,.089,k*.041,.032,.081,{seg:6});
    }
    hoop(g,-.197,.057,0,.032,.008,amber);
  }else for(const k of [-1,1]){
    g.push({rz:k*.793,z:k*.021});
    link(g,V(0,-.234,0),V(0,.201,0),.022,oak,'wood');
    pearl(g,0,-.217,0,.027);
    if(kind==='pick')for(const d of [-1,1])g.mat('iron','#718699').rod(V(0,.149,0),V(.144*d,.099,0),.043,.009);
    else{
      g.mat('iron','#7d92a2').box(0,.111,0,.14,.07,.06);
      g.mat('iron','#d5e9eb').box(-.072,.079,0,.067,.14,.052,{rz:-.21});
    }
    g.pop();
  }
  g.pop().pop();
}
function weathercock(g,far){
  const wing='#ed8831';
  gilt(g).sphere(0,.165,0,.108,{sx:1.42,sy:.93,sz:.65});
  pearl(g,.103,.275,0,.073);
  for(let i=0;i<3;i++)pearl(g,.063+i*.033,.327+.008*(i%2),0,.028,wine,'enamel');
  gilt(g).rod(V(.135,.284,0),V(.24,.264,0),.036,.001);
  for(const s of [-1,1]){
    pearl(g,.124,.285,s*.061,.012,iron,'iron');
    g.mat('brass',wing).sphere(-.038,.165,s*.054,.077,{rz:.45,sx:1.5,sy:.69,sz:.313});
    link(g,V(-.052*s,.012,0),V(-.041*s,.128,0),.009);
  }
  for(let j=0;j<4;j++){
    const pt=t=>V(-.098-.193*Math.sin(t*1.85)-.018*j,.181+.235*Math.sin(t*2.38+j*.114)-.042*j,0);
    for(let i=0;i<6;i++)g.mat('brass',j%2?wing:gold).rod(pt(i/6),pt((i+1)/6),.02,.021-i*.003,{seg:6});
  }
  link(g,V(-.421,.017,0),V(.36,.017,0),.013);
  gilt(g).rod(V(.31,.017,0),V(.447,.017,0),.052,.001,{seg:4});
  if(!far)for(const k of [-1,1])gilt(g).poly([V(-.22,.015,0),V(-.392,.078*k,0),V(-.352,.014,0)]);
}
export function mechanisms(kind,enemy,spin){
  const result=kind==='mill'?[]:spin.slice();
  const add=(axis,at,speed,build,arc=0,offset=0)=>{
    const g=new Geo(2954);build(g);
    result.push({axis,at,speed,parts:g.build(),arc,offset});
  };
  if(kind==='mill')add('z',[.28,2.195,.522],.72,wheel);
  if(kind==='farm')add('y',[-.469,1.795,-.166],.51,g=>{g.push({s:.774});weathercock(g,false);g.pop();},34,.78);
  if(kind==='school')add('x',[0,1.967,-.2],1.941,g=>{
    g.mat('brass',gold).lathe(0,-.334,0,[[.138,0],[.147,.036],[.11,.09],[.08,.219],[.062,.24],[.017,.246]],{seg:14});
    hoop(g,0,-.286,0,.131,.011,amber,true);
    link(g,V(0,-.348,0),V(0,0,0),.016,iron,'iron');
    pearl(g,0,-.365,0,.031,bronze);
  },12);
  if(signs[kind]){
    const [x,y,z,s,motif]=signs[kind];
    add('z',[x,y,z],1.79+s*.42,g=>swingingSign(g,motif,s),6.365,kind.length*.53);
  }
  return result;
}

export function guild(kind,enemy,far){
  const g=new Geo(18002+kind.length*21);g.stage(ST.fit);
  const herald=livery(enemy);
  if(signs[kind])bracket(g,signs[kind]);
  if(kind==='mill'){
    spire(g,false,.28,2.042,-.2,.593,.82,{low:far,lean:-.065,copper:true});
    pennon(g,false,.217,2.993,-.2,.442,.3,false,{...herald,silk:wine});
    for(let i=0;i<8;i++){
      const a=(i+.5)*TAU/8;
      g.push({x:.28,z:-.2,ry:a});g.push({z:.476});
      g.mat('enamel',i%2?wine:pine).box(0,1.412,.007,.392,.114,.053);
      gilt(g).box(0,1.508,.009,.399,.017,.061);
      if(!far)gilt(g).box(0,1.432,.042,.059,.058,.01,{rz:.785});
      g.pop().pop();
    }
    link(g,V(.28,2.195,.326),V(.28,2.195,.55),.063,tar,'wood');
  }else if(kind==='market'){
    pavilion(g,far);
    if(!far)for(const k of [-1,1]){
      lanthorn(g,k*1.28,1.4,1.275,.92);
      crate(g,k*1.185,0,-1.139,{s:1.34});
      barrel(g,k*1.29,0,-.938,{s:.944});
    }
  }else if(kind==='school'){
    g.stage(ST.roof);
    spire(g,enemy,0,2.054,-.2,.322,.543,{square:true,low:far});
    for(const k of [-1,1])for(const j of [-1,1]){
      const x=.184*k,z=-.2+.186*j;
      g.mat('wood',oak).box(x,1.514,z,.049,.523,.049);
      g.mat('enamel',butter).box(x,1.538,z,.068,.056,.068);
    }
    g.mat('enamel',pine).box(0,1.978,-.2,.46,.064,.46);
    g.mat('enamel',wine).box(0,1.534,-.2,.465,.055,.465);
    facade(g,0,.756,.574,.696,.717,sea,far);
    g.stage(ST.fit);
    book(g,0,1.087,.685,.266,far);quill(g,.158,1.225,.714,.26,'#f1ad32',far);
    for(const k of [-1,1]){
      g.mat('wood',oak).beam(V(.322*k,.437,.47),V(.322*k,.722,.63),.041,.041);
      if(!far)lanthorn(g,k*.263,.751,.621,.592);
    }
  }else if(kind==='storehouse'){
    // The cargo hook pokes out under a painted and gilded loading gable.
    facade(g,0,1.375,1.039,.671,.737,pine,far);
    badge(g,false,0,1.894,1.097,.112,true,true);
    for(const k of [-1,1]){
      link(g,V(k*.331,1.334,.912),V(k*.214,1.597,1.074),.022,oak,'wood');
      if(!far)lanthorn(g,k*.302,1.368,1.091,.717);
    }
    if(!far){
      g.mat('iron',iron).rod(V(0,1.713,1.036),V(0,1.625,1.266),.036,.023);
      g.mat('brass',amber).torus(0,1.612,1.26,.075,.015,{ry:HP,seg:14});
      link(g,V(0,1.58,1.291),V(0,1.03,1.291),.009,tar,'rope');
      hoop(g,0,1.017,1.292,.047,.012,bronze);
    }
    if(far)awning(g,-.753,.787,.8,.736,.486,[pine,butter],true);
  }else if(kind==='inn'){
    awning(g,-.748,1.047,.481,.981,.826,[wine,butter],far,7);
    awning(g,.628,.818,.415,.673,.344,[wine,amber],far,5);
    for(const k of [-1,1]){
      link(g,V(-.748+.453*k,0,1.299),V(-.748+.453*k,.96,1.299),.02,oak,'wood');
      pearl(g,-.748+.453*k,.991,1.299,.041);
      if(!far)lanthorn(g,-.748+.424*k,.805,1.339,.667);
    }
    facade(g,0,1.297,.485,.615,.771,wine,far);
    g.mat('planks',tar).cyl(0,0,0,.18,.18,.077,{rx:HP,y:1.66,z:.57,seg:18});
    hoop(g,0,1.66,.613,.177,.024,amber);
    for(let i=0;i<9;i++){
      const a=i*2.4,r=Math.sqrt(i/9)*.075;
      pearl(g,Math.sin(a)*r,1.632+.072-i*.017,.635,.0335,i%3===0?'#672264':'#9a367e','enamel');
    }
    g.mat('enamel','#69a544').sphere(.05,1.762,.625,.042,{sx:1.63,rz:.33,sz:.47});
    if(!far)ivy(g,1.079,.012,.414,'f',.306,.972);
  }else if(kind==='bakery'){
    awning(g,-.152,.747,.356,.944,.453,[wine,butter],far,7);
    facade(g,.08,.741,.311,.506,.554,'#a73727',far);
    for(let j=-1;j<=1;j++){
      g.mat('glaze',j?'#e5841b':'#ffbb42').sphere(.074+j*.077,1.017,.401,.061,{sy:2.177,sz:.66,rz:-j*.365});
      if(!far)for(let s=0;s<3;s++)g.mat('paint',butter).box(.077+j*.081,.954+s*.045,.461,.071,.014,.012,{rz:.266});
    }
    if(!far)lanthorn(g,.688,.727,.334,.773);
  }else if(kind==='farm'){
    link(g,V(-.47,1.457,-.166),V(-.469,1.809,-.166),.023,iron,'iron');
    pearl(g,-.469,1.726,-.166,.052);
    if(!far)for(const k of [-1,1]){
      g.push({x:.858+k*.276,z:.528,rz:k*.04});
      g.mat('wood',oak).beam(V(0,.042,0),V(0,.77,0),.062,.066);
      link(g,V(0,.1,0),V(-k*.244,.497,0),.02,butter,'paint');
      g.pop();
    }
  }else if(kind==='woodcutter'){
    // Crossed, bone-white antlers on the lodge.
    for(const k of [-1,1]){
      for(let i=0;i<6;i++){
        const pt=j=>V(-.219+k*.08*j,1.384+.044*j+.003*j*j,-.11);
        g.mat('enamel',butter).rod(pt(i),pt(i+1),.043-.0055*i,.035-.0055*i,{seg:7});
        if(i>1)g.mat('enamel',butter).rod(pt(i),pt(i).add(V(-.039*k,.08+.028*i,-.009)),.026,.004);
      }
    }
  }else if(kind==='stables'){
    facade(g,0,.66,.254,.547,.619,wine,far);
    g.push({x:0,y:1.152,z:.36,s:.84});swingingSign(g,'shoe',1);g.pop();
    for(const k of [-1,1])pennon(g,enemy,k*1.309,1.127,-.253,.398,.21,false,{...herald,silk:enemy?wine:pine});
  }else if(kind==='watchtower'){
    spire(g,enemy,.16,2.897,-.2,.689,.947,{square:true,low:far,lean:.064});
    pennon(g,enemy,.221,3.976,-.2,.684);
    drape(g,enemy,.153,2.237,.369,.39,.805,far);
  }else if(kind==='barracks'){
    spire(g,enemy,-.88,2.242,-.02,.467,.89,{low:far,lean:-.044});
    pennon(g,enemy,-.92,3.256,-.02,.682);
    drape(g,enemy,-.88,1.778,.41,.31,.812,far);
    badge(g,enemy,.044,1.087,.716,.141,true,far);
    for(const k of [-1,1])pennon(g,enemy,1.238*k,.352,1.286,.534,.33,false);
  }else if(kind==='townhall'){
    spire(g,enemy,0,2.954,-.42,.394,.817,{low:far,copper:true});
    for(const k of [-1,1])drape(g,enemy,.918*k,1.334,.556,.263,.874,far);
    badge(g,enemy,0,1.065,.691,.144,true,far);
    for(const k of [-1,1]){
      link(g,V(.489*k,.937,.702),V(.5*k,1.246,.702),.018,iron,'iron');
      if(!far)lanthorn(g,.5*k,1.329,.702,.877);
    }
  }else if(kind==='palace'){
    spire(g,enemy,.5,2.447,.49,.594,1.204,{square:true,low:far,copper:true});
    spire(g,enemy,-1.6,2.344,.2,.355,1.1,{low:far,lean:-.047});
    pennon(g,enemy,.5,3.761,.49,.696,.297);
    pennon(g,enemy,-1.642,3.545,.2,.502,.25,false);
    for(const k of [-1,1])drape(g,enemy,.5+k*.309,2.229,.964,.194,.835,far);
    badge(g,enemy,.5,1.084,1.061,.143,true,far);
    if(!far)for(let i=0;i<4;i++)lanthorn(g,-1.25+i*.379,1.14,.673,.749);
  }else if(kind==='chapel'){
    spire(g,enemy,-.2,1.811,.4,.297,.798,{low:far,copper:true});
    link(g,V(-.2,2.794,.4),V(-.2,3.027,.4),.016);
    link(g,V(-.304,2.936,.4),V(-.096,2.936,.4),.016);
    hoop(g,.34,.941,.59,.209,.016);
    for(const k of [-1,1]){
      if(!far)lanthorn(g,.34+k*.257,.684,.664,.647);
    }
  }
  return g.build();
}
