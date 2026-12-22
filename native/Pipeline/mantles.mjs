// A travelling fold runs from the shoulders to the hem. Four overlapping
// joint influences keep the embroidered fields in the same moving surface.
import {Group} from 'three';
import {surface} from '../../src/physique.js';
import {tau,gold,cream} from './sewing.mjs';

export function mantle(v,F){
  const long=F.kind==='knight',mounted=!!v.horse;
  if(!mounted&&!['swordsman','guard','pikeman','militia'].includes(F.kind))return;
  const len=long?.892:mounted?.546:F.kind==='swordsman'?.846:F.kind==='militia'?.415:.585;
  const pivot=new Group(),joints=[],anchors=[];
  v.j.spine.add(pivot);pivot.position.set(0,.509,-.151);
  const n=4;
  for(let i=0;i<n;i++){
    const j=new Group(),holder=new Group();
    (joints[i-1]||pivot).add(j);
    if(i)j.position.y=-len/n;
    j.add(holder);holder.position.y=i*len/n;
    joints.push(j);anchors.push(holder);
  }
  function swing(name,t,dir){
    const go=['walk','charge','run'].includes(name),fight=name==='fight',cheer=name==='cheer';
    const lift=go?.274:cheer?.183:fight?.142:.029;
    const amp=go?.086:cheer?.126:fight?.123:.036;
    const turn=v.j.spine.rotation.y,lean=v.j.spine.rotation.x;
    for(let i=0;i<n;i++){
      const phase=t*tau*(go||name==='idle'?2:1)-1.43*i+F.k*.57;
      const early=i===0;
      const angle=(early?(mounted?.667:.25)+lift: i===1?-.095:mounted?-.088:-.041)
        +amp*(.651+.243*i)*Math.sin(phase)+amp*.41*Math.cos(phase*2-.951);
      joints[i].rotation.set(angle+(early?Math.max(-.4,-lean*.79):0),
        (dir*.037+amp*Math.sin(phase+.465))*.71-(early?turn*.34:0),
        .016+Math.sin(phase*(go||name==='idle'?.5:1)+1.73)*amp+turn*.081);
    }
  }
  function gown(g,lod){
    const {silk,deep,accent,white}=F.house;
    const cols=[34,14,8][lod],rows=[26,9,6][lod];
    const at=(u,t,o,back=0)=>{
      const a=2*u-1;
      const f=Math.sin(u*tau*4+.5*t),pleat=Math.cos(u*tau*5-.51*t);
      const w=(.243+.145*t)*(long?1.16:1);
      const x=a*w;
      const hem=1-Math.pow(Math.abs(a),3)*.105+.026*f;
      o.p.set(x,-t*len*hem,-.014-.012*t-.039*f*t-.025*pleat-.027*Math.cos(a*2.7)+back);
      o.c.set(silk).multiplyScalar((.813+.151*f+.17*pleat)*(1-.222*t));
    };
    g.raw('wool',surface(cols,rows,(u,t,o)=>{
      at(u,t,o);
      if(u<.032||u>.968||t>.91)o.c.set(deep);
    },{closed:false,uv:[3,3]}));
    const stripe=(x,y,w,h,color)=>{
      g.raw('wool',surface(Math.max(2,Math.ceil(w*cols)),Math.max(2,Math.ceil(h*rows)),(u,t,o)=>{
        at(x+u*w,y+t*h,o,-.005);
        o.c.set(color);
      },{closed:false}));
    };
    stripe(0,.922,1,.035,cream);
    if(lod===2)return;
    stripe(0,.878,1,.017,gold);
    stripe(0,.006,.017,.916,gold);stripe(.983,.006,.017,.916,gold);
    if(lod)return;
    // A compass rose or the thorn, worked directly into the back, follows
    // all four waves. Parametric embroidery avoids floating pasted badges.
    const stitch=(fn,col)=>{
      g.raw('wool',surface(10,8,(u,v,o)=>{
        const [a,b]=fn(u,v);
        at(.5+a*.264,.414+b*.213,o,-.01);
        o.c.set(col);
      },{closed:false}));
    };
    if(F.enemy){
      for(const s of [-1,1]){
        stitch((u,v)=>[s*(.041+.89*v+u*.217*Math.sin(Math.PI*v)),.81-1.41*v-.128*Math.sin(Math.PI*v)],white);
        stitch((u,v)=>[s*.23*Math.sin(v*Math.PI)*u,.453-1.462*v],gold);
      }
    }else{
      for(let i=0;i<8;i++){
        stitch((u,v)=>{
          const a=i*tau/8+.352*(1-v)*(u*2-1);
          const r=.238+v*(i%2?.53:.787);
          return [Math.sin(a)*r,Math.cos(a)*r];
        },i%2?white:gold);
      }
      stitch((u,v)=>[Math.sin(u*tau)*v*.243,Math.cos(u*tau)*v*.243],cream);
    }
    for(let j=0;j<10;j++){
      g.raw('wool',surface(5,2,(u,t,o)=>{
        at((j+.5+(u-.5)*.747*Math.sin(Math.PI*t))/10,.718+.127*t,o,-.006);
        o.c.set(j%2?accent:white);
      },{closed:false}));
    }
  }
  function skin(geometry,bones){
    const {position:p,skinIndex:indices,skinWeight:weights}=geometry.attributes;
    const ids=anchors.map(a=>bones.indexOf(a));
    for(let i=0;i<p.count;i++){
      const t=Math.max(0,Math.min(n-1,-p.getY(i)/len*n));
      const j=Math.min(n-2,Math.floor(t)),w=Math.round((t-j)*255);
      indices.setXY(i,ids[j],ids[j+1]);
      weights.array[4*i]=255-w;weights.array[4*i+1]=w;
    }
  }
  return {anchors,gown,skin,swing};
}
