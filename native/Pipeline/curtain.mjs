// The layout and joins stay on the browser grid. Straight bays can be baked
// and drawn in one piece. Branches and damaged stretches still use the post
// and the independent half runs so they can be rebuilt as neighbours change.
import {Geo,V} from '../../src/geo.js';
import {HP,TAU,shade} from '../../src/kit.js';
import {wallPier,wallRun,palisadePost,palisadeRun} from '../../src/bld/castle.js';
import {livery} from './regalia.mjs';

const light='#f2d9a6', ash='#8b7d72', sand='#d6bd91', moss='#495034';
const block=(g,x,y,z,w,h,d,c=light)=>g.mat('rock',c).box(x,y,z,w,h,d);

function parapet(g){
  // Drip stones, outriggers under the machicolations and broken coping.
  block(g,0,1.487,0,.695,.037,.695,ash);
  block(g,0,1.515,0,.738,.042,.738);
  for(const k of [-1,1]){
    for(const j of [-1,1])
      block(g,k*.3,1.791,j*.3,.146,.035+.016*g.rng(),.146);
  }
  for(let side=0;side<4;side++){
    g.push({ry:HP*side});
    for(const s of [-1,1]){
      block(g,s*.1167,1.779,.30,.157,.032+.012*g.rng(),.144);
      block(g,s*.234,1.34,.315,.075,.09,.078,sand);
      block(g,s*.234,1.403,.329,.093,.091,.087);
    }
    g.pop();
  }
}

// Recessed cross loop. The opening tapers inwards from the stone reveal.
function loop(g){
  g.push({y:.827,z:.334});
  block(g,0,0,0,.193,.391,.046,ash);
  block(g,0,.026,.023,.158,.324,.017,'#322a2a');
  for(const side of [-1,1]){
    const a=.018*side,b=.089*side;
    for(const [y,h] of [[.024,.144],[.201,.144]]){
      block(g,(a+b)*.5,y,.035,.073,h,.04,shade(sand,.86+g.rng()*.22));
    }
  }
  block(g,0,-.025,.029,.237,.043,.091);
  block(g,0,.348,.03,.221,.046,.079);
  block(g,0,.342,.067,.061,.075,.038,light);
  g.pop();
}

function escutcheon(g,enemy){
  const {gold,white,deep,silk}=livery(enemy);
  g.push({y:1.158,z:.355});
  // A bowed heater shield with two enamel fields, a boss and painted rim.
  for(const [r,z] of [[1,0],[.897,.009]]){
    for(const s of [-1,1]){
      const pt=(x,y,h)=>V(x*s*r,y*r,z+h);
      const half=[pt(0,.239,.041),pt(.189,.216,0),pt(.161,-.077,.009),pt(.109,-.169,.023),pt(0,-.259,.039)];
      if(s>0)half.reverse();
      g.mat('rock',r===1?gold:s===1?deep:silk).poly(half);
    }
  }
  for(let k=0;k<8;k++){
    const a=k*TAU/8;
    const point=(angle,r)=>V(Math.sin(angle)*r,.027+Math.cos(angle)*r,.061-r*.084);
    g.mat('rock',k%2?gold:white).poly([point(a+.47,.049),point(a,k%2?.089:.137),point(a-.47,.049)]);
  }
  g.mat('rock',gold).sphere(0,.028,.055,.057,{seg:8,rings:5,sz:.57});
  g.pop();
}

function creeper(g,y,drop,sign){
  const palette=[moss,'#4a6525','#799735','#41683d','#859d4a','#637d27','#acd04e'];
  const origin=sign*(.21+g.rng()*.069);
  const drift=(g.rng()-.4)*.183;
  for(let j=0;j<3;j++){
    const x=origin+(j-1)*.051, length=drop*(j===1?1:.22+.68*g.rng());
    const steps=Math.ceil(length/.035);
    for(let i=0;i<steps;i++){
      // Leaves are lightly folded to catch sunlight along one face. Their
      // different inclinations keep a small patch legible in raking light.
      const t=i/steps,k=i%2===1?-1:1,w=.024*(1+g.rng())*(1.16-.39*t);
      const xx=x+(Math.sin(6*t)*.023+drift*t)*sign;
      const yy=y-length*t;
      const zz=.358+g.rng()*.029-.02*t+(yy>1.478?.037:0);
      const base=V(xx,yy,zz),tip=V(xx+k*w*.96,yy-w*1.4,zz+w*.41);
      const mid=V(xx+k*w*.429,yy-w*.63,zz+w*.77);
      const color=palette[Math.floor(g.rng()*palette.length)];
      for(const s of [-1,1]){
        const side=V(mid.x+s*w*.818,mid.y+s*k*w*.487,zz+w*.301);
        const verts=[base,side,tip,mid];if(s>0)verts.reverse();
        g.mat('rock',s>0?color:shade(color,.779)).poly(verts);
      }
    }
  }
}

function stone(g,style,enemy,straight){
  wallPier(g);
  parapet(g);
  // A broader, splayed foot in large courses of weathered freestone.
  block(g,0,-.311,0,.712,.452,.712,ash);
  block(g,0,.146,0,.703,.088,.703,sand);
  block(g,0,.239,0,.731,.054,.731,light);
  for(const face of straight?[0,2]:[0,1,2,3]){
    g.push({ry:HP*face});
    const variant=(style+face)%6;
    if(variant===2||variant===4)loop(g);
    if(straight&&style===5)escutcheon(g,enemy);
    if(variant===1||variant===3||variant===4)creeper(g,1.57,.394+.737*g.rng(),variant===1?-1:1);
    if(variant===0||variant===1)creeper(g,.348,.27,-1);
    g.pop();
  }
}
function timber(g,style,straight){
  palisadePost(g);
  for(const y of [.223,.936,1.243]){
    const n=y<1?3:2;
    for(let i=0;i<n;i++)
      g.mat('wood',i%2?'#c89056':'#ffda91').cyl(0,y+i*.019,0,.100,.098,.016,{seg:9});
  }
  if(!straight)return;
  for(const k of [1,-1]){
    const s=style%2?1:-1;
    g.mat('wood','#996237').beam(V(-.39*s,.248,.082*k),V(.38*s,.89,.082*k),.062,.044);
    for(const x of [-.336,0,.336]){
      g.mat('iron','#4f4039').sphere(s*x,.56+x*.836,k*.112,.024,{seg:6,rings:4});
    }
  }
}

export function curtain(kind,end,style=0,enemy=false){
  const stonework=kind==='wall',full=end==='bay';
  const g=new Geo((stonework?723:921)+131*style);
  const run=stonework?wallRun:palisadeRun;
  if(full)for(const s of [1,-1]){
    // The first part of a stone run is hidden inside the square pier.
    const inset=stonework?.274:0;
    g.push({x:s*inset,ry:s*HP});run(g,.5-inset,0);g.pop();
  }
  if(end==='run')run(g,.51,0);
  else if(stonework)stone(g,style,enemy,full);
  else timber(g,style,full);
  return g.build({grime:stonework?.19:.264});
}
