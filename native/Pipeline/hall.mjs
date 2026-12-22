// The royal map room doubles as a model stand. Dimensions here are metres.
// The raised brass rim and the inlaid compass belong to the turntable.
import {Geo,V} from '../../src/geo.js';
import {HP,TAU,shade} from '../../src/kit.js';
import {badge,drape} from './regalia.mjs';

const oak='#75402c',cherry='#8d4632',chocolate='#432533',ink='#282138';
const gold='#eda94d',bronze='#ab6131',bone='#ffe5ab',sea='#254954';
const pin=(g,x,y,z,r,c=gold)=>g.mat('brass',c).sphere(x,y,z,r,{seg:7,rings:4});
function compass(){
  const g=new Geo(9834,{jitter:.009});
  function disc(y,r,d,k,c){
    g.mat(k,c).cyl(0,y-d,0,r,r,d,{seg:96});
  }
  function rim(y,r,d,c){
    g.mat('brass',c).torus(0,y,0,r,d,{rx:HP,seg:96,tubeSeg:6});
  }
  disc(-.416,3.823,.377,'wood',chocolate);
  disc(-.067,3.666,.361,'wood',cherry);
  disc(-.029,3.71,.053,'brass',bronze);
  disc(-.015,3.661,.039,'planks',oak);
  disc(-.009,3.223,.068,'wood',sea);
  rim(-.439,3.711,.083,bronze);rim(-.394,3.693,.023,gold);
  rim(-.063,3.696,.063,gold);rim(-.009,3.237,.026,bone);
  rim(-.033,3.141,.047,gold);
  const p=(a,r,y=0)=>V(r*Math.sin(a),y,r*Math.cos(a));
  for(let i=0;i<64;i++){
    const a=TAU*i/64;
    const t=i%4===0?.218:i%2===0?.147:.086;
    g.mat('brass',i%4===0?bone:gold).beam(p(a,3.082-t),p(a,3.082),.018,.014);
    if(i%2)continue;
    const q=p(a,3.466,-.014);
    pin(g,q.x,q.y,q.z,.061);
    g.push({ry:a});
    g.mat('brass',bronze).box(0,-.222,3.675,.166,.356,.027,{rz:.062});
    pin(g,0,-.189,3.69,.043);
    const color=i%4===0?shade(oak,1.08):chocolate;
    g.mat('wood',color).box(0,-.208,3.656,.217,.34,.033);
    g.pop();
  }
  const points=(a,r,b,c)=>g.mat('stone',c).poly([p(a,.158),p(a+b,.661),p(a,r)],{});
  for(let j=0;j<16;j++){
    const a=j*TAU/16,r=j%2?1.477:j%4===0?2.815:2.379;
    points(a,r,.185,j%2?'#528173':'#deaa63');
    points(a,r,-.185,j%2?'#88a190':'#fff1c1');
    if(j%2)continue;
    for(let k of [-1,1])
      g.mat('brass',k===1?gold:bone).poly([p(a+k*.239,2.722),p(a+k*.393,2.419),p(a+k*.39,2.596)]);
  }
  disc(.002,.377,.014,'brass',bronze);
  disc(.006,.298,.012,'glaze','#6c3033');
  return g.build();
}
function mapRoom(){
  const g=new Geo(498,{jitter:.047});
  g.mat('planks','#735447').box(0,-.877,0,53,.277,37);
  g.mat('masonry','#634445').box(0,-1,-9.861,47,14,1);
  g.mat('wood',chocolate).box(0,-.73,-9.073,47,3.68,.69);
  for(const s of [-1,1]){
    for(let j=0;j<15;j++){
      const x=s*(.44+j*.878);
      g.mat('wood',j%2?oak:cherry).box(x,-.72,-8.763,.838,3.16,.127);
      g.mat('wood',ink).box(x+.42,-.72,-8.622,.079,3,.121);
    }
    // Splayed curtains draw the eye to the lit figure.
    for(let j=0;j<35;j++){
      const at=(i,t)=>{
        const x=.128*i;
        return V(s*(x-.043+.335*Math.sin(t*2.3)),2.218+8.6*t+.217*Math.sin(x*2.13)*Math.exp(-t*4),-8.31+.173*Math.sin(x*6.48+t*1.7));
      };
      for(let n=0;n<10;n++){
        const a=n/10,b=(n+1)/10;
        g.mat('fabric',j===0||j===34?'#b97638':n===0?'#21404d':'#162e43')
          .poly([at(j,a),at(j+1,a),at(j+1,b),at(j,b)]);
      }
    }
    for(let j=0;j<3;j++){
      const x=s*(4.936+j*4.31);
      g.mat('rock','#60535a').box(x,-.72,-8.844,1.147,11,1.47);
      g.mat('wood',chocolate).box(x,-.64,-7.873,.461,10.85,.649);
      for(const y of [.18,1.79,7.09,8.83]){
        g.mat('wood',oak).box(x,y,-8.19,1.25,.427,1.683);
        g.mat('brass',bronze).box(x,y+.212,-8.19,1.27,.113,1.696);
      }
      for(const dir of [-1,1])g.mat('wood',cherry).beam(V(x,5.17,-8.02),V(x+dir*2.016,8.39,-8.02),.393,.528);
      drape(g,s===1,x-s*1.926,7.917,-7.91,2.11,5.07);
      const z=-6.318;
      g.mat('iron',ink).beam(V(x,2.24,-7.86),V(x,3.046,z),.158,.161);
      g.mat('brass',gold).cyl(x,3.11,z,.437,.278,.326,{seg:8});
      g.mat('glow','#ffe392').cyl(x,3.436,z,.318,.278,.811,{seg:8});
      g.mat('brass',bronze).cyl(x,4.227,z,.064,.491,.382,{seg:8});
      for(let i=0;i<8;i++){
        const a=i*TAU/8;
        g.mat('iron',ink).cyl(x+.316*Math.sin(a),3.43,z+.316*Math.cos(a),.026,.031,.831,{seg:5});
      }
      pin(g,x,4.621,z,.123);
    }
  }
  for(const y of [.102,1.864,2.005,7.791,8.327]){
    g.mat('wood',oak).box(0,y,-8.591,41,.213,.727);
    g.mat('brass',bronze).box(0,y+.045,-8.206,41,.048,.113);
  }
  badge(g,false,0,7.677,-7.798,1.183,true);
  return g.build();
}
export function cabinet(pack){
  pack('windrose',{main:compass()});
  pack('maproom',{main:mapRoom()});
}
