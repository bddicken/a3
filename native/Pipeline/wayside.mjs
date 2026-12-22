// Small features of the king's road. The compass is set into the paving at
// four-way junctions. All road furniture is decorative and has no collider.
import {Geo,V} from '../../src/geo.js';
import {TAU,HP,shade} from '../../src/kit.js';
import {badge} from './regalia.mjs';
const gold='#efb746',iron='#39262a',oat='#ffe0a3',blue='#214b68',brick='#b85837',oak='#76452a';
function mosaic(){
  const g=new Geo(417,{jitter:.024});
  const pt=(a,r,h)=>V(r*Math.sin(a),h,r*Math.cos(a));
  const ring=(r0,r1,h,n,palette)=>{
    for(let i=0;i<n;i++){
      const a=i*TAU/n+.009,b=(i+1)*TAU/n-.009;
      const color=palette[i%palette.length];
      g.mat('stone',shade(color,.8+.25*g.rng())).poly([pt(a,r0,h),pt(a,r1,h),pt(b,r1,h),pt(b,r0,h)]);
      g.mat('stone',iron).poly([pt(a,r1,h),pt(a,r1,.009),pt(b,r1,.009),pt(b,r1,h)]);
    }
  };
  ring(.367,.412,.037,32,['#cb966b','#cfaa76','#deb689','#b2885d']);
  ring(.334,.365,.041,32,[oat,brick]);
  g.mat('stone',blue).cyl(0,.013,0,.335,.353,.031,{seg:40});
  for(let i=0;i<8;i++){
    const a=i*TAU/8,r=i%2?.211:.322;
    for(const k of [-1,1]){
      g.mat('stone',k===1?gold:oat).poly([pt(a,.017,.065),pt(a+k*.382,.1,.054),pt(a,r,.048)]);
    }
  }
  g.mat('stone','#ac5431').cyl(0,.059,0,.05,.067,.011,{seg:16});
  g.mat('stone',gold).cyl(0,.068,0,.027,.037,.008,{seg:12});
  return g.build();
}
function waypost(){
  const g=new Geo(238);
  g.mat('rock','#b4aa94').box(0,-.05,0,.157,.16,.154);
  g.mat('wood',oak).box(0,.076,0,.072,.977,.073);
  for(const h of [.106,.544,.925])g.mat('iron',iron).box(0,h,0,.081,.04,.082);
  for(const k of [-1,1]){
    const h=.756+k*.107;
    g.push({y:h,ry:k*.61+.23,rz:k*.072});
    g.mat('planks','#daa360').box(.067*k,-.065,0,.456,.13,.097);
    g.mat('planks','#d49b58').box(k*.277,-.042,0,.093,.094,.091,{rz:.785});
    for(const s of [-1,1]){
      g.mat('enamel',k===1?blue:'#843528').box(k*.069,-.052,.049*s,.439,.104,.01);
      for(let j=0;j<3;j++){
        const x=k*(j*.087+.046);
        for(const t of [-1,1])g.mat('enamel',oat).beam(V(x,.032*t,.057*s),V(x+.041*k,0,.057*s),.014,.013);
      }
      g.mat('brass',gold).sphere(-.086*k,.013,.068*s,.013,{seg:6,rings:4});
    }
    g.pop();
  }
  g.mat('brass',gold).cone(0,.967,0,.086,.087,{seg:4,ry:.785});
  g.mat('brass',gold).sphere(0,1.081,0,.041,{seg:8,rings:6});
  return g.build();
}
function lamp(){
  const g=new Geo(613);
  g.mat('rock','#9c9180').box(0,-.051,0,.172,.172,.17);
  g.mat('wood',oak).box(0,.116,0,.074,1.008,.074);
  for(const h of [.17,.837,1.061])g.mat('iron',iron).box(0,h,0,.087,.054,.088);
  g.mat('wood',oak).beam(V(0,.772,0),V(0,1.038,.232),.038,.049);
  g.mat('wood',oak).box(0,1, .123,.072,.058,.462);
  g.mat('brass',gold).torus(0,.934,.277,.044,.009,{ry:HP,seg:10,tubeSeg:4});
  g.mat('iron',iron).rod(V(0,.831,.277),V(0,.991,.277),.013,.012);
  g.mat('copper','#44887a').cone(0,.777,.277,.123,.126,{seg:6});
  g.mat('glow',oat).cyl(0,.588,.277,.093,.072,.193,{seg:6});
  g.mat('iron',iron).cyl(0,.562,.277,.082,.049,.036,{seg:6});
  for(let j=0;j<6;j++){
    let a=j*TAU/6;
    g.mat('iron',iron).rod(V(.073*Math.sin(a),.588,.277+.073*Math.cos(a)),V(.093*Math.sin(a),.776,.277+.093*Math.cos(a)),.006,.006,{seg:5});
  }
  badge(g,false,0,.395,.051,.064,false,true);
  return g.build();
}
function furrow(seed){
  const g=new Geo(seed);
  for(let i=0;i<7;i++){
    const x=(i+.5)/7-.5;
    const at=(z,x,y)=>V(x-.017*Math.cos(2.9*z+x),y,z);
    for(let j=0;j<7;j++){
      const a=j/7-.5,b=(j+1)/7-.5;
      for(const s of [-1,1]){
        g.mat('soil',s===1?'#b58657':'#976139').poly([at(a,x,.051),at(b,x,.051),at(b,x+s*.069,.009),at(a,x+s*.069,.009)]);
      }
      if(g.rng()<.54)g.mat('soil','#ebbe8a').sphere(x,.05,a+.05,.023,{seg:4,rings:3,sz:1.47});
    }
  }
  return g.build();
}
export function roadside(pack){
  pack('milepost',{main:waypost()});
  pack('streetlamp',{main:lamp()});
  pack('crossroads',{main:mosaic()});
  pack('furrows',{main:furrow(6725)});
}
