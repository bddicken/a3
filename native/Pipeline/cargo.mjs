// Clothing and cargo share the villagers' spine coordinates, in metres.
// Keep the outer grips compatible with the carry poses and the shop icons.
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {Geo,V} from '../../src/geo.js';
import {TAU,HP} from '../../src/kit.js';
import {goodsParts} from '../../src/people.js';

const little={seg:7,rings:4};
const wire={seg:14,tubeSeg:4};
function hamper(g){
  // The ribs follow the taper. Raised bands pass over and under the uprights.
  for(let i=0;i<16;i++){
    const a=i*TAU/16;
    const at=(d,y,b)=>V(Math.cos(a+b)*d,y,.36+Math.sin(a+b)*d);
    g.mat('rope',i%2?'#b88444':'#dba767').rod(at(.13,.012,-.092),at(.189,.17,.099),.0052,.0043,{seg:4});
  }
  for(let i=0;i<6;i++){
    const r=.134+i*.01;
    g.mat('rope',i%2?'#c99049':'#976431').torus(0,.02+i*.027,.36,r,.0063,{rx:HP,...wire,seg:16});
  }
  for(const s of [-1,1]){
    g.mat('rope','#d6a85b').torus(.181*s,.18,.36,.046,.009,{ry:HP,sz:1,sy:1.2,...wire,seg:10});
  }
}
function provisions(g,key){
  if(key==='bread'){
    for(const [x,z,ry,h] of [[-.053,.317,.32,0],[.052,.42,-.5,0],[0,.36,1.23,.068]]){
      g.push({x,y:.193+h,z,ry});
      g.mat('leather',h?'#dd822b':'#c46c24').sphere(0,0,0,.068,{sx:1.69,sy:.77,seg:14});
      // Pale cuts in the crust with a toasted ridge on one side.
      for(const i of [-1,0,1]){
        g.mat('leather','#ffe498').sphere(.046*i,.042-.004*i*i,0,.012,{sx:1.12,sy:1,sz:4.53,ry:.34,...little});
        g.mat('leather','#ef9934').sphere(.046*i+.009,.041-.004*i*i,0,.012,{sx:1.11,sy:1.19,sz:4.88,ry:.34,...little});
      }
      g.pop();
    }
  }else if(key==='fish'){
    for(const [x,z,ry,h,c] of [[-.03,.33,.2,0,'#468a98'],[.026,.415,-.3,0,'#639da4'],[0,.36,1.3,.069,'#528490']]){
      g.push({x,y:.191+h,z,ry,rx:.24});
      g.mat('iron',c).sphere(0,0,0,.052,{sx:2.65,sz:.52});
      g.mat('iron','#e0ece0').sphere(-.008,-.012,0,.039,{sx:3,sz:.736,seg:9,rings:5});
      for(const s of [-1,1]){
        g.mat('leather','#ee8b54').sphere(.141,.026*s,0,.012,{sx:4.56,sz:.61,rz:s*.57,...little});
        g.mat('brass','#f8e393').sphere(-.091,.014,.019*s,.011,little);
        g.mat('leather','#181828').sphere(-.093,.014,.026*s,.0067,little);
        g.mat('leather','#e1854c').sphere(-.025,-.006,.029*s,.011,{sx:2,sz:.38,rz:-.5,...little});
      }
      g.pop();
    }
  }
}
function piglet(g){
  // Carry the animal across both arms with its snout facing outwards.
  g.push({y:.143,z:.372,rz:.117});
  g.mat('skin','#efa391').sphere(0,0,0,.134,{sx:1.55,sy:.95});
  g.mat('leather','#733a2d').sphere(-.097,.038,.035,.107,{sx:.84,sz:.89,sy:.82});
  for(const s of [-1,1])for(const x of [-.114,.104]){
    g.mat('skin','#e79386').rod(V(x,-.03,s*.064),V(x*1.265,-.156,s*.082),.046,.023,{seg:8});
    g.mat('leather','#643538').sphere(x*1.29,-.154,s*.083,.027,{sy:1.25,...little});
  }
  g.mat('skin','#df8076').torus(-.208,.041,.021,.026,.008,{...wire,ry:.22});
  g.push({x:.173,y:.04,z:.03,ry:-.42,rz:-.146});
  g.mat('skin','#ffb6a4').sphere(0,0,0,.103,{sx:1.11,sy:1.016});
  g.mat('skin','#f38684').sphere(.107,-.014,0,.053,{sx:.596,sy:.84});
  for(const s of [-1,1]){
    g.mat('leather','#763739').sphere(.134,-.012,.021*s,.01,{sy:1.26,...little});
    g.mat('skin','#ea8572').cone(-.029,.061,s*.064,.049,.092,{seg:5,rx:s*.74,rz:.45});
    g.mat('skin','#ac4f47').cone(-.006,.067,s*.061,.03,.074,{seg:5,rx:s*.74,rz:.68});
    g.mat('leather','#341f24').sphere(.071,.027,s*.072,.0135);
    g.mat('skin','#ffeebd').sphere(.078,.032,s*.081,.0048,little);
  }
  g.pop();g.pop();
}
function forestry(g,key){
  if(key==='log'){
    for(const [z,r] of [[.857,.081],[-.807,.09]]){
      for(const f of [.23,.63,.93])g.mat('wood','#a86c37').torus(.27,.65,z,r*f,.00285,{...wire,sy:.936});
      g.mat('wood','#85532c').beam(V(.218,.705,z),V(.254,.669,z),.004,.004);
    }
    g.mat('bark','#86613f').rod(V(.34,.667,-.435),V(.408,.72,-.448),.043,.029);
    g.mat('wood','#f3c68d').rod(V(.408,.72,-.448),V(.411,.722,-.449),.024,.022);
    for(let i=0;i<10;i++){
      const a=i*TAU/10;
      const at=(d,z)=>V(.27+d*Math.cos(a),.65+d*Math.sin(a),z);
      g.mat('bark',i%2?'#926c48':'#705035').rod(at(.098,-.58+i%3*.17),at(.087,.73-i%4*.104),.01,.005,{seg:4});
    }
  }else{
    for(const z of [-.67,.69])for(const dz of [-.017,0,.017]){
      g.mat('rope','#956137').box(.25,.551,z+dz,.265,.146,.015,{ry:.033,rx:-.022});
    }
  }
}
function stitch(g,key){
  const cord=key==='grain'?'#b24729':'#327593';
  for(const [z,r] of [[-.182,.214],[-.15,.217],[.103,.201]])
    g.mat('fabric',cord).torus(.3,.7,z,r,.008,{...wire,seg:12,sy:.74});
  for(let i=0;i<9;i++)
    g.mat('rope','#f8dd9d').rod(V(.278,.862,.025-i*.022),V(.324,.862,.017-i*.022),.0034,.0034,{seg:4});
  for(const s of [-1,1]){
    g.mat('rope',cord).torus(.3+s*.028,.753,.25,.031,.006,{...wire,rx:.65,sy:.437});
    g.rod(V(.3,.749,.24),V(.3+.041*s,.729,.322),.005);
  }
}
function merchant(g,key){
  if(key==='stone'){
    g.mat('rock','#d8d2bd').add(new RoundedBoxGeometry(.387,.269,.301,1,.037),{y:.201,z:.36,ry:.094});
    for(let i=0;i<5;i++)g.mat('rock','#a49b89').box(.127-i*.025,.264,.501+i*.0024,.009,.044,.003,{rz:-.15});
  }else if(key==='gold'){
    for(const x of [-.13,.13])for(const z of [.234,.486])
      for(const y of [.047,.144])g.mat('brass','#ffbd51').sphere(x,y,z,.009,little);
    g.mat('iron','#413a3c').box(0,.088,.489,.058,.079,.012);
    g.mat('brass','#fdad3e').torus(0,.12,.503,.022,.004,wire);
    for(let i=0;i<7;i++)g.cyl(-.123+i*.039,.22,.397+.017*(i%2),.024,.024,.01+i%3*.01,{seg:10});
  }else if(key==='wine'){
    for(const z of [-.27,.27]){
      g.mat('iron','#5a4433').torus(.27,.67,z,.101,.006,wire);
      for(const dx of [-.054,0,.054])
        g.mat('wood','#683a24').box(.27+dx,.592,z,.003,.156,.005);
    }
    g.mat('wood','#d8a368').rod(V(.27,.607,.27),V(.27,.607,.285),.021,.018);
    g.mat('brass','#c69d52').torus(.27,.607,.281,.02,.004,wire);
  }
}
export function cargo(key){
  const g=new Geo(42,{jitter:.07,uvMul:1/3.5});
  let old=goodsParts(key);
  if(['bread','fish','sausage','ore','goldore','coal'].includes(key)){
    if(key==='bread'||key==='fish')old=old.filter(p=>p.key==='thatch'||p.key==='rope');
    hamper(g);provisions(g,key);
  }else if(key==='pig'){
    old=[];piglet(g);
  }else if(key==='grain'||key==='flour')stitch(g,key);
  else if(key==='log'||key==='plank')forestry(g,key);
  else if(['stone','wine','gold'].includes(key)){
    if(key==='stone')old=[];
    merchant(g,key);
  }else return old;
  return [...old,...g.build()];
}
