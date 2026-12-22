// Campaign arms on shields, collars and articulated shoulder pieces. The same
// compass and thorn are cast into the fortifications and the royal cog.
import {V} from '../../src/geo.js';
import {surface} from '../../src/physique.js';
import {badge} from './regalia.mjs';
import {tau,half,sweep,profile,brass,cloth,stud,pearl,cream,gold,silver,tint} from './sewing.mjs';
const shade='#28344e',damascene='#62778f',hide='#7e4428';

function buckler(g,F,lod){
  const {silk,deep,accent}=F.house,n=[40,16,10][lod];
  g.mat(lod?'figure':'planks','#764325').cyl(0,0,0,.343,.34,.041,{rx:half,seg:n,y:0,z:.01});
  g.mat('enamel',silk).cyl(0,0,0,.327,.33,.023,{rx:half,seg:n,y:0,z:.034});
  const at=(r,a,z)=>V(r*Math.sin(a),r*Math.cos(a),z);
  for(let j=0;j<8;j++){
    const a=j*tau/8,b=a+tau/16;
    g.mat('enamel',j%2?accent:deep).poly([at(.097,a-.195,.049),at(.302,a,.049),at(.302,b,.049),at(.097,a+.195,.049)]);
    if(!lod)brass(g,j%2?gold:cream).poly([at(.254,b+.105,.052),at(.29,b,.052),at(.254,b-.105,.052),at(.176,b,.052)]);
  }
  g.mat('iron',silver).torus(0,0,.031,.339,.021,{seg:n,tubeSeg:lod?4:7});
  if(lod<2)brass(g).torus(0,0,.048,.304,.008,{seg:n,tubeSeg:4});
  if(!lod){
    for(let j=0;j<16;j++){
      const a=j*tau/16;
      stud(g,.336*Math.sin(a),.336*Math.cos(a),.05,.013,j%2?gold:cream);
    }
    badge(g,F.enemy,0,0,.051,.128,false,true);
  }else{
    brass(g).sphere(0,0,.056,.106,{sz:.51,seg:9,rings:4});
  }
}

function heater(g,F,lod){
  // Bent across the chest. Each concentric band follows the outline all
  // the way around the pointed tip. The reverse is a separate leather pad.
  const {silk,deep,accent}=F.house;
  const path=[[-.002,.342],[.126,.273],[.251,.295],[.283,.265],[.273,.111],[.24,-.107],
    [.208,-.187],[.135,-.285],[.081,-.329],[.002,-.423]];
  path.push(...path.slice().reverse().map(([x,y])=>[-x,y]));
  const shape=path.map(([x,y])=>V(x,y,0));
  function position(point,r,d){
    const x=point.x*r,y=point.y*r;
    return V(x,y,d-.843*x*x-.099*y*y);
  }
  const band=(key,color,a,b,h0,h1)=>{
    for(let j=0;j<shape.length;j++){
      const p=shape[j],q=shape[(j+1)%shape.length];
      const col=Array.isArray(color)?color[j%color.length]:color;
      g.mat(key,col).poly([position(p,a,h0),position(q,a,h0),position(q,b,h1),position(p,b,h1)]);
    }
  };
  band('leather','#613727',.001,.97,-.004,-.035);
  band('iron',shade,.97,1,-.035,-.019);
  band('iron',silver,1,1,-.019,.028);
  band('brass',gold,1,.906,.028,.04);
  band('enamel',deep,.906,.829,.04,.033);
  band('enamel',[silk,silk,tint(silk,.82),silk],.829,.001,.033,.071);
  if(lod===2)return;
  band('brass',cream,.843,.821,.041,.037);
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const y=.174-.052*j;
      g.mat('enamel',j===1?accent:cream).poly([
        V(.031*s,y,.076),V(.179*s,y+.047,.031),V(.134*s,y-.014,.052),V(.062*s,y-.042,.07)
      ]);
    }
    brass(g).poly([V(0,-.087,.081),V(s*.102,-.144,.046),V(0,-.284,.067),V(s*.052,-.152,.064)]);
  }
  if(!lod){
    for(const k of [1,2,4,6,8,10,12,14,16,17,18]){
      const p=position(shape[k],.944,.039);
      stud(g,p.x,p.y,p.z,.012,cream);
    }
    badge(g,F.enemy,0,.015,.079,.139,false,false);
  }else brass(g).sphere(0,.014,.073,.128,{sz:.33,seg:9,rings:4});
}
export function shield(g,F,lod){
  // Local right, up, forward become the forearm's y, z, x respectively.
  g.push({x:.117,y:-.14,ry:half}).push({rz:half});
  if(F.heater)heater(g,F,lod);
  else buckler(g,F,lod);
  if(!lod)for(const s of [-1,1]){
    sweep(g,'leather','#4b291f',[[-.167,s*.079,-.019],[-.096,s*.078,-.131],[.088,s*.078,-.147],[.162,s*.079,-.017]],
      [.014,.026,.019],{flat:.296,side:V(0,0,1),seg:5,n:8});
  }
  g.pop().pop();
}

export function spaulder(g,F,lod,s){
  if(F.kind==='militia'||F.light&&s===1&&F.kind!=='scout')return;
  const small=F.light,hero=F.kind==='knight',n=[36,12,7][lod],{deep,silk,accent}=F.house;
  const plate=small?'leather':'iron',rim=small?hide:gold;
  g.push({x:.016*s,s:hero?1.11:small?.94:1});
  // Overlapping lames beneath a single fluted cop. The widest part is
  // over the deltoid, with the point swept down on the outside.
  const shape=(o,a,v)=>{
    const side=Math.sin(a)*s,edge=1-v;
    o.p.y+=(-.053*side-.018*side*side)*edge;
    if(!small)o.c.multiplyScalar(1+.091*Math.sin(11*a));
  };
  profile(g,plate,small?'#81452f':damascene,
    [[-.093,.131,.126],[ -.07,.14,.149],[.007,.128,.142],[.035,.05,.075]],n,6,shape);
  profile(g,plate,small?'#663025':hero?'#abbdd2':'#808ea4',
    [[-.033,.146,.158],[.005,.158,.17],[.051,.145,.161,.008*s,0,0,.003],
    [.092,.109,.122,.021*s,0,0,.006],[.12,.061,.08,.015*s,0,0,.003],[.124,.0005]],n,7,shape);
  profile(g,'brass',rim,[[-.043,.146,.16],[-.03,.153,.167],[-.019,.151,.164]],n,0,(o,a)=>shape(o,a,0));
  profile(g,'wool',silk,[[-.021,.153,.165],[-.007,.16,.171],[.002,.161,.172]],n,0,(o,a,v)=>shape(o,a,v*.282));
  if(lod){g.pop();return;}
  for(let j=-4;j<=4;j++){
    const a=j*.42,sn=Math.sin(a),cs=Math.cos(a);
    const x=.151*s*sn,y=-.031-.052*sn-.018*sn*sn,z=.166*cs;
    stud(g,x,y,z,.008,cream);
    if(!small&&j%2===0){
      sweep(g,'brass',j===0?gold:silver,[[.161*sn*s,.004-.042*sn,.172*cs],
        [(.139*sn+.009)*s,.065-.025*sn, .151*cs],[.088*s*sn,.112,.093*cs],[.021*s,.125,0]],
        [.003,.007,.004,.002],{n:7,seg:5});
    }
  }
  brass(g).sphere(s*.018,.125,0,.024,{sy:.42,seg:9,rings:5});
  if(!small){
    g.push({x:s*.147,z:.022,y:.002,ry:s*half,rz:-s*.12});
    badge(g,F.enemy,0,.01,0,.042,false,true);
    g.pop();
  }
  g.pop();
}

export function gorget(g,F,lod){
  const {silk,deep,white,accent}=F.house;
  const n=[32,14,8][lod];
  const mail=!F.light,hero=F.kind==='knight';
  const key=mail?'iron':'leather',color=mail?'#8695ac':hide;
  const fall=(o,a,v)=>{o.p.y-=(.048+.081*Math.pow(Math.abs(Math.cos(a)),9))*(1-v)*Math.max(0,Math.cos(a));};
  if(!mail||hero||F.kind==='swordsman'){
    profile(g,'wool',silk,[[.462,.225,.188],[.501,.254,.148,0,0,.011,.007],[.53,.214,.136],[.556,.123,.111],[.578,.106,.098]],n,9,fall);
    profile(g,'wool',deep,[[.458,.232,.19],[.477,.245,.183]],n,7,(o,a,v)=>fall(o,a,.154*v));
    profile(g,'brass',gold,[[.457,.233,.191],[.467,.239,.191]],n,7,(o,a,v)=>fall(o,a,.087*v));
  }else{
    profile(g,key,color,[[.449,.251,.175],[.465,.268,.169],[.507,.249,.138],[.542,.163,.115],[.555,.125,.108]],n,7,fall);
    profile(g,'brass',gold,[[.447,.254,.177],[.463,.269,.174]],n,7,(o,a,v)=>fall(o,a,.232*v));
  }
  if(lod===2)return;
  profile(g,key,mail?damascene:'#522e25',[[.508,.241,.153],[.523,.222,.147],[.551,.163,.118],[.574,.135,.104],[.595,.116,.104]],
    n,9,(o,a,v)=>{o.p.y-=.089*Math.max(0,Math.cos(a))*(1-v);});
  for(const side of [-1,1]){
    const path=[[0,.415,.155],[.125*side,.435,.14],[.212*side,.463,.092],[.243*side,.508,0]];
    sweep(g,'brass',mail?cream:gold,path,[.006,.009,.008,.006],{seg:lod?4:6,n:lod?4:12});
    stud(g,.2*side,.476,.102,.024,gold);
    if(lod)continue;
    for(let i=0;i<6;i++){
      const t=i/6;
      stud(g,side*.2*t,.438+.048*t*t,.154-t*t*.042,.0068,cream,6);
    }
  }
  if(lod)return;
  badge(g,F.enemy,0,.388,.198,hero?.058:.047,true,true);
  for(let i=0;i<13;i++){
    const a=(i-6)*.155;
    g.mat('iron',i%2?damascene:silver).torus(.258*Math.sin(a),.256-.04*Math.cos(a),.153*Math.cos(a),.022,.0045,{seg:10,tubeSeg:4,ry:a});
  }
}

export function arms(g,F,lod){
  const {kind,house}=F,n=lod?6:12;
  const bind=(y,z,r,w,c)=>g.mat('brass',c).cyl(0,y,z,r,r,w,{seg:n});
  const inlay=(p,end,r)=>brass(g).rod(V(...p),V(...end),r,r*.62,{seg:n});
  if(kind==='knight'||kind==='swordsman'){
    // A diamond section with a darker fuller. The bevel has its own normal
    // right to the point, so it flashes as the wrist turns.
    g.mat('leather','#6a3325').cyl(0,-.137,.03,.022,.023,.221,{seg:n});
    for(const s of [-1,1]){
      const base=V(0,.086,.03+s*.05),edge=V(0,.808,.03+s*.029),pt=V(0,.988,.03);
      for(const d of [-1,1]){
        const h=V(.014*d,.086,.03),t=V(.012*d,.808,.03);
        g.mat('iron',s===1?'#d2dce5':'#8495b6').poly([base,h,t,edge]);
        g.mat('iron',silver).poly([edge,t,pt]);
        if(!lod)g.mat('iron',shade).poly([h,V(.014*d,.109,.03+s*.011),V(.0124*d,.71,.03+s*.008),V(.0124*d,.747,.03)]);
      }
      sweep(g,'brass',gold,[[0,.082,.03],[0,.087,.093*s+.03],[0,.114,.157*s+.03],[0,.15,.174*s+.03]],
        [.028,.016,.014,.005],{seg:n,n:lod?4:9});
      if(!lod){
        stud(g,0,.147,.171*s+.03,.016,cream);
        g.push({x:s*.027,y:.089,z:.03,ry:half*s});
        badge(g,F.enemy,0,0,0,.041,false,true);g.pop();
      }
    }
    stud(g,0,-.129,.03,.041);
    if(!lod)for(let j=0;j<7;j++)bind(.025*j-.11,.03,.023,.005,j%2?gold:cream);
    return;
  }
  if(kind==='pikeman'||kind==='spearman'||kind==='guard'){
    const h=kind==='pikeman'?2.25:1.3;
    g.mat('wood','#c49461').cyl(0,-.828,.05,.017,.023,h+.828,{seg:n});
    bind(-.846,.05,.026,.074,silver);
    bind(h-.094,.05,.029,.117,damascene);
    bind(h-.102,.05,.032,.021,gold);
    const len=kind==='pikeman'?.41:.307;
    for(const s of [-1,1]){
      const p=V(s*.064,h+.085,.05);
      for(const d of [-1,1]){
        const hilt=V(0,h,.05),tip=V(0,h+len,.05),mid=V(0,h+.081,.05+d*.022);
        g.mat('iron',s===1?silver:'#8ca3b7').poly([hilt,p,mid]);
        g.mat('iron',s===1?'#dce4ea':'#8a98aa').poly([mid,p,tip]);
      }
      inlay([0,h-.023,.05],[s*.097,h+.034,.05],.0145);
      if(lod===0)stud(g,.096*s,h+.033,.05,.0125);
    }
    if(!lod)for(let j=0;j<6;j++)bind(h-.147-.017*j,.05,.023,.011,j%2?gold:shade);
    return;
  }
  if(['axeman','militia','scout'].includes(kind)){
    g.mat('wood','#94623b').cyl(0,-.215,.03,.025,.021,.89,{seg:n});
    bind(.407,.03,.034,.202,damascene);
    for(const y of [-.212,.277,.354,.412,.586,.64])bind(y,.03,.032,.022,gold);
    const section=[[.4,.04],[.492,.112],[.485,.137],[.315,.168],[.273,.259],[.492,.29],[.694,.244],[.619,.118],[.597,.04]];
    const shape=section.map(([y,z])=>V(0,y,z));
    for(const s of [-1,1]){
      const hub=V(.037*s,.547,.181);
      for(const [i,a] of shape.entries()){
        const b=shape[(i+1)%shape.length];
        g.mat('iron',i===4||i===5?silver:'#546980').poly([a,b,hub]);
      }
      if(!lod){
        g.push({x:.038*s,y:.541,z:.178,ry:s*half});
        badge(g,F.enemy,0,0,0,.045,false,true);
        g.pop();
      }
    }
    g.mat('iron',silver).cone(0,.657,.03,.027,.078,{seg:5});
    g.mat('iron',damascene).rod(V(0,.573,.03),V(0,.533,-.11),.057,.025,{seg:6});
  }
}

export function pennant(g,F,lod){
  const {silk,deep}=F.house;
  const len=F.kind==='pikeman'?.472:.348;
  g.raw('wool',surface(lod?7:19,6,(u,v,o)=>{
    const tip=Math.sin(Math.PI*v);
    const x=u*len*(1-.304*tip*u*u);
    o.p.set(.019-.057*Math.sin(7*u)*u,-.167*v-.067*u+.038*Math.sin(u*5.44),-x);
    o.c.set(v===0||v===1?gold:v===.5?deep:silk);
  },{closed:false}));
  if(!lod){
    brass(g).poly([V(.035,-.08,-.046),V(.03,-.042,-.077),V(.023,-.075,-.132),V(.029,-.105,-.077)]);
  }
}
