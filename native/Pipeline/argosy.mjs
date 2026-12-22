// The Royal Venture carries the winged sun. The gilt osprey on the stem
// repeats the recurved sweep of the market roof and the lord's standards.
import {V} from '../../src/geo.js';
import {HP,TAU,crate,barrel} from '../../src/kit.js';
import {badge,pennon,livery} from './regalia.mjs';

const gold='#efaa36',pale='#ffdb82',navy='#103965',red='#af2630',tar='#3b2018',hemp='#cfa26e',salt='#fff3cd';
const line=(g,a,b,r=.018,key='rope',col=hemp)=>g.mat(key,col).rod(a,b,r,r,{seg:6});
const gilt=(g,a,b,r=.034)=>line(g,a,b,r,'brass',gold);
function osprey(g){
  g.push({y:2.187,z:7.311,rx:.124});
  g.mat('brass',gold).sphere(0,.248,.184,.514,{sx:.655,sy:1.58,sz:.993,rx:-.6,seg:16});
  g.mat('brass',pale).sphere(0,.8,.452,.357,{sx:.789,sy:1.354,rx:-.44,seg:16});
  g.mat('glaze',salt).sphere(0,1.16,.71,.346,{sx:.839,sy:.872,sz:1.272,seg:16,rings:9});
  g.mat('brass',gold).rod(V(0,1.16,.913),V(0,1.037,1.346),.182,.08,{seg:9});
  g.mat('brass',bronze).rod(V(0,1.045,1.334),V(0,.873,1.361),.084,.012,{seg:9});
  for(const s of [-1,1]){
    g.mat('enamel',navy).sphere(s*.267,1.201,.795,.085,{sx:.45});
    g.mat('brass',gold).sphere(s*.298,1.197,.808,.048);
    gilt(g,V(s*.285,1.251,1.014),V(s*.247,1.342,.526),.043);
    for(let i=0;i<4;i++){
      g.mat('brass',i%2?pale:gold).rod(V(s*.154,1.34-.121*i,.553),V(s*.279,1.543-.148*i,.103-i*.1),.092,.003);
    }
    // Flight feathers laid along the bulwarks. The penultimate wingtip
    // catches the highlight from above the rail.
    for(let j=0;j<7;j++){
      const A=V(s*.238,.654-.097*j,.347-.041*j);
      const B=V(s*(.94+.036*j),.784-.142*j,-.89);
      const C=V(s*(1.88-.104*j),1.227-.246*j,-2.24+.067*j);
      const D=V(s*(1.171-.027*j),.471-.17*j,-1.205);
      const E=V(s*.343,.234-.11*j,-.137);
      g.mat('brass',j%2?pale:gold).poly([A,B,C,D,E]);
      g.mat('brass',bronze).poly([E,D,C,D.clone().add(V(0,-.109,0)),E.clone().add(V(0,-.05,0))]);
      gilt(g,A,B,.026);gilt(g,B,C,.022);
    }
    for(let j=0;j<5;j++)g.mat('brass',pale).sphere(s*.324,.52-.187*j,-.117,.134,{sx:.6,sy:1.84,sz:.924,rx:-.51});
  }
  g.pop();
}
const bronze='#ba6225';

function jib(g){
  const head=V(0,9.539,2.43),tack=V(0,4.372,9.427),clew=V(1.32,4.473,3.872);
  const at=(u,v)=>{
    const p=head.clone().lerp(tack,v).lerp(head.clone().lerp(clew,v),u);
    p.x+=Math.sin(Math.PI*v)*u*1.027+Math.sin(Math.PI*u)*v*.726;
    p.z+=.117*v*Math.sin(u*20+v*.731);
    p.y+=Math.sin(Math.PI*u)*.369*v;
    return p;
  };
  for(let i=0;i<12;i++)for(let j=0;j<28;j++){
    const s=i/12,t=(i+1)/12,a=j/28,b=(j+1)/28;
    const c=i===0||i===11||j===27?gold:i===1||i===10||j===26?red:j>=23?navy:j%2?'#ffe7b0':salt;
    g.mat('sail',c).poly([at(s,a),at(s,b),at(t,b),...(j===0?[]:[at(t,a)])]);
    if(i%6===0)line(g,at(s,a),at(s,b),.013);
    if(j===27)line(g,at(s,b),at(t,b),.022);
  }
  line(g,clew,V(1.9,2.25,1.72),.033);
  line(g,head,V(0,11.374,.1));
  line(g,tack,V(0,4.174,9.531));
}
function lantern(g,s){
  const x=s*1.61;
  g.push({x,y:4.23,z:-6.26});
  g.mat('iron',tar).cyl(0,-.224,0,.173,.067,.43,{seg:6});
  g.mat('glow','#ffeebb').cyl(0,.206,0,.237,.169,.552,{seg:6});
  g.mat('copper','#31968e').cone(0,.754,0,.314,.415,{seg:6});
  g.mat('brass',gold).sphere(0,1.168,0,.081);
  for(let i=0;i<6;i++){
    const p=a=>V(Math.sin(a)*.183,.205,Math.cos(a)*.183);
    const q=a=>V(Math.sin(a)*.254,.762,Math.cos(a)*.254);
    const a=i*TAU/6,b=(i+1)*TAU/6;
    gilt(g,p(a),q(a),.021);gilt(g,p(a),p(b));gilt(g,q(a),q(b));
  }
  g.pop();
}
export function outfitting(g){
  osprey(g);
  jib(g);
  // Stern lights, a gilt transom, cabin shutters and a carved rudder.
  g.push({y:2.94,z:-6.551,ry:Math.PI});
  g.mat('planks',navy).box(0,-.797,0,3.365,1.447,.24);
  for(const y of [-.46,.333,.74])gilt(g,V(-1.76,y,.16),V(1.76,y,.16),.068);
  for(let i=-3;i<=3;i++){
    g.mat('glass',salt).box(.428*i,-.39,.167,.306,.562,.04);
    for(const s of [-1,1])line(g,V(.428*i+.151*s,-.39,.203),V(.428*i-.151*s,.182,.203),.018,'wood',tar);
  }
  badge(g,false,0,.618,.208,.536,true);
  g.mat('wood',tar).box(0,-3.246,.6,.274,2.692,.793,{rx:.162});
  for(let j=0;j<3;j++)g.mat('brass',bronze).box(0,-.674-j*.724,.389,.292,.142,1.072);
  g.pop();
  for(const s of [-1,1]){
    lantern(g,s);
    g.push({x:s*1.545,y:3.922,z:-5,ry:s*HP});
    badge(g,false,0,0,.202,.314,true);g.pop();
    g.mat('planks','#924429').box(s*.939,1.649,1.071,.991,.22,1.4);
    for(let j=0;j<4;j++)crate(g,s*(.579+.5*(j%2)),1.867,.752+.63*Math.floor(j/2),{s:2.86});
    barrel(g,s*.612,1.89,1.86,{s:3.55});
    line(g,V(s*2.2,2.156,1.234),V(0,11.318,.166),.036);
    line(g,V(s*1.4,2.9,5.696),V(0,4.209,9.705),.045);
    for(let i=0;i<4;i++)g.mat('rope',hemp).torus(s*1.19,1.771+.073*i,-.671,.411,.047,{rx:HP,tubeSeg:4,seg:16});
  }
  // Ship's wheel on the quarterdeck.
  g.mat('wood',tar).box(0,3.36,-4.009,.268,1.09,.21);
  for(let i=0;i<8;i++){
    const p=V(.58*Math.sin(i*TAU/8),4.292+.58*Math.cos(i*TAU/8),-3.831);
    line(g,V(0,4.292,-3.831),p,.043,'wood',tar);
    g.mat('brass',gold).sphere(p.x,p.y,p.z,.055,{seg:7});
  }
  g.mat('wood','#8a4824').torus(0,4.292,-3.831,.431,.069,{seg:24});
  g.mat('brass',gold).sphere(0,4.292,-3.831,.114);
  g.mat('wood',tar).rod(V(0,3.419,-5.576),V(0,7.846,-5.576),.095,.072);
  pennon(g,false,0,6.765,-5.576,1.245,-.628,true,{...livery(false),silk:red});
  pennon(g,false,0,10.977,.1,1.36,-.693,false);
  line(g,V(0,7.654,-5.576),V(0,9.891,.1));
}
