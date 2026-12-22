// Use the same bodkin and fletching in the archer's hand and in flight.
// Model space looks down +Z. The free projectile is flipped for Unity.
import {Group,Quaternion} from 'three';
import {Geo,V} from '../../src/geo.js';
import {tau,half,brass,stud,cream,gold,silver,sweep,cloth} from './sewing.mjs';
import {livery} from './regalia.mjs';
const oak='#9d6030',tack='#482621',horn='#492f2e';
const Y=V(0,1,0),Z=V(0,0,1);
export function shaft(g,bolt,house,lod=0){
  const len=bolt?.589:.831,w=bolt?.011:.008,seg=lod?4:7;
  g.mat('wool',bolt?'#a27144':'#deba81').rod(V(0,0,0),V(0,0,len),w,w*.81,{seg});
  for(let i=0;i<3;i++){
    const a=i*tau/3,c=i===1?cream:house.silk;
    g.push({rz:a});
    cloth(g,c).poly([V(0,0,.016),V(0,.039,.009),V(0,.039,.099),V(0,0,.149)]);
    g.pop();
  }
  if(!lod)brass(g).rod(V(0,0,.157),V(0,0,.175),w*1.22,w*1.22,{seg});
  const h=bolt?.028:.024;
  for(const s of [-1,1]){
    for(const d of [-1,1])g.mat('iron',silver).poly([
      V(0,0,len+.093),V(s*h,0,len-.014),V(0,h*d*.57,len+.006)
    ]);
  }
}
export function projectile(kind,enemy){
  const g=new Geo(1224);
  if(kind==='stone'){
    g.mat('cliff','#ad9c86').sphere(0,0,0,.159,{seg:11,rings:9,sx:.951,sy:.926,rx:.36});
    const parts=g.build();
    const p=parts[0].geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const r=1+.054*Math.sin(x*54+z*47)*Math.cos(y*95.2);
      p.setXYZ(i,x*r,y*r,z*r);
    }
    return parts;
  }
  g.push({ry:Math.PI,s:.58});
  shaft(g,kind==='bolt',livery(enemy));
  return g.pop().build();
}

function bow(g,F,lod){
  const n=lod?5:10;
  for(const s of [-1,1]){
    const path=[[0,0,.064],[0,.169*s,.048],[0,.322*s,-.014],[0,.494*s,-.143],[0,.587*s,-.153],[0,.645*s,-.132]];
    sweep(g,'wood',oak,path,[.026,.021,.014,.011,.009],{seg:n,n:lod?7:15,side:V(1,0,0),flat:.76});
    if(!lod){
      sweep(g,'brass',cream,path.map(([x,y,z])=>[x,y,z+.012]),[.008,.006,.003],{seg:5,n:12});
      for(let j=0;j<3;j++)brass(g).cyl(0,(.118+.017*j)*s,.052,.028,.029,.007,{seg:n});
    }
    g.mat('leather',horn).rod(V(0,.541*s,-.151),V(0,.649*s,-.132),.014,.005,{seg:n});
    stud(g,0,s*.604,-.143,.013);
    if(!lod)cloth(g,F.house.silk).cyl(0,s*.21,.031,.026,.026,.043,{rx:-.36*s,seg:n});
  }
  g.mat('leather',tack).cyl(0,-.097,.065,.024,.024,.198,{seg:n});
}

function stock(g,F,lod){
  const n=lod?5:10;
  sweep(g,'wood',oak,[[0,-.044,-.289],[0,-.02,-.103],[0,0,.12],[0,0,.433],[0,0,.597]],
    [.045,.038,.048,.037,.031],{seg:n,side:V(1,0,0),n:9,flat:.815});
  g.mat('iron','#394359').box(0,.027,.287,.076,.013,.638);
  for(const s of [-1,1]){
    sweep(g,'iron','#627088',[[0,0,.529],[.152*s,0,.515],[.28*s,.01,.465],[.367*s,.021,.412]],
      [.034,.029,.016,.009],{seg:n,n:lod?5:12,side:V(0,0,1),flat:.536});
    stud(g,s*.366,.023,.411,.016);
    if(!lod)for(const z of [.111,.317,.467])stud(g,s*.033,.002,z,.013);
  }
  brass(g).torus(0,-.041,.111,.046,.007,{ry:half,sz:.68,seg:lod?7:13,tubeSeg:4});
  g.mat('iron','#787e85').torus(0,-.019,.62,.056,.009,{rx:half,seg:lod?7:15,tubeSeg:4});
  if(!lod)cloth(g,F.house.silk).box(0,-.07,-.157,.074,.08,.086);
}

export function archery(v,F){
  if(!['bowman','crossbowman'].includes(F.kind))return;
  const bolt=F.kind==='crossbowman';
  const tool=v.j.tool;
  const arrow=new Group(),lines=[new Group(),new Group()];
  const bones=[arrow,...lines];
  for(const b of bones)tool.add(b);
  const decorate=(attach,pin,lod)=>{
    attach(tool,g=>bolt?stock(g,F,lod):bow(g,F,lod));
    if(lod===2)return;
    pin(arrow,g=>shaft(g,bolt,F.house,lod));
    for(const line of lines)
      pin(line,g=>g.mat('wool',cream).cyl(0,0,0,.0034,.0034,1,{seg:4,open:true}));
  };
  const update=(name,t)=>{
    const shooting=name==='fight';
    let draw=0;
    const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
    let nock;
    if(!bolt){
      const target=tool.worldToLocal(v.j.elL.localToWorld(V(0,-.29,.028)));
      if(shooting)draw=smooth((t-.151)/.254)*(1-smooth((t-.617)/.043));
      const rest=V(-.025,.072,.066);
      nock=V(-.021,.062,-.143).lerp(target,draw);
      nock.z=Math.min(nock.z,-.143);
      const aim=rest.sub(nock).normalize();
      arrow.quaternion.setFromUnitVectors(Z,aim);
    }else{
      draw=shooting?smooth((t-.573)/.303)+(1-smooth((t-.467)/.039)):1;
      nock=V(0,.058,.41-.366*draw);
    }
    for(let i=0;i<2;i++){
      const line=lines[i],side=i===0?-1:1;
      const anchor=bolt?V(.366*side,.023,.411):V(0,.601*side,-.143);
      const dir=nock.clone().sub(anchor);
      line.position.copy(anchor);
      line.scale.y=dir.length();
      line.quaternion.setFromUnitVectors(Y,dir.normalize());
    }
    arrow.position.copy(nock);
    arrow.scale.setScalar((bolt?draw>.93:shooting&&t>.117&&t<.66)?1:0);
  };
  return {bones,decorate,update};
}
