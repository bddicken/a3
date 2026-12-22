import {Geo,V} from '../../src/geo.js';
import {HP,TAU} from '../../src/kit.js';

export function brazier(){
  const g=new Geo(577);
  const iron='#38252c',gilt='#ed9f39';
  for(let i=0;i<3;i++){
    const a=i*TAU/3;
    const p=(r,y)=>V(r*Math.sin(a),y,r*Math.cos(a));
    g.mat('iron',iron).rod(p(.155,0),p(.054,.509),.034,.024,{seg:7});
    g.mat('brass',gilt).rod(p(.143,.043),p(.164,.019),.044,.042,{seg:7});
  }
  for(const y of [.238,.447,.509])g.mat('brass',gilt).torus(0,y,0,y<.4?.117:.081,.017,{rx:HP,seg:12,tubeSeg:4});
  g.mat('iron',iron).lathe(0,.456,0,[[.08,0],[.116,.03],[.174,.133],[.186,.175],[.155,.176],[.111,.078]],{seg:12});
  g.mat('brass',gilt).torus(0,.631,0,.18,.016,{rx:HP,seg:14,tubeSeg:4});
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    g.mat('brass',gilt).rod(V(.115*Math.sin(a),.483,.115*Math.cos(a)),V(.187*Math.sin(a),.626,.187*Math.cos(a)),.011,.011,{seg:5});
    g.mat('glow','#ff450b').sphere(.102*Math.sin(a),.607,.102*Math.cos(a),.061,{seg:6,rings:4});
  }
  for(let j=0;j<9;j++){
    const r=Math.sqrt(j)*.035,a=j*2.4,h=.24+g.rng()*.18-.04*r;
    const base=V(Math.sin(a)*r,.623,Math.cos(a)*r);
    const A=base.clone().add(V(.021,.102,0)),B=base.clone().add(V(-.021,h*.69,.013)),C=base.clone().add(V(.041,h,-.011));
    const key='flame';
    g.mat(key,'#ffcc4d').rod(base,A,.063,.067,{seg:6});
    g.mat(key,'#ff8219').rod(A,B,.067,.031,{seg:6});
    g.mat(key,'#ff4109').rod(B,C,.031,.001,{seg:6});
  }
  return g.build();
}
