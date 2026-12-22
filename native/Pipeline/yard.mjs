// Only present while a real building job is in progress. A bay, winch,
// hanging sling and stock of split boards have independent pivots.
import {Geo,V} from '../../src/geo.js';
import {HP,shade,barrel,crate,ladder,wheel} from '../../src/kit.js';
import {pennon} from './regalia.mjs';

const oak='#7c4327',pine='#d4974e',dark='#50292a',hemp='#dcb46f',iron='#403739',gold='#fad15c',red='#cd4928',cream='#fff3bb';
const tie=(g,x,y,z,r=.033)=>{
  for(let i=0;i<3;i++)g.mat('rope',i===2?'#aa733b':hemp).torus(x,y+.012*i,z,r,.008,{seg:9,tubeSeg:4,rx:HP});
};
const rope=(g,a,b,r=.006)=>g.mat('rope',hemp).rod(a,b,r,r,{seg:6});
const timber=(g,a,b,w,col=oak)=>g.mat('wood',col).beam(a,b,w,w);

function materials(g,w,h){
  const x=w*.5-.036,z=h*.5-.032;
  g.mat('stone','#765034').box(0,-.053,0,w-.023,.068,h-.021);
  for(let i=0;i<55*w*h;i++){
    const px=x*(2*g.rng()-1),pz=z*(2*g.rng()-1),s=.011+Math.pow(g.rng(),3)*.026;
    g.mat('stone',shade('#925e37',.55+1.01*g.rng())).sphere(px,.013,pz,s,{seg:5,rings:3,sx:1.8,sz:1.3,sy:.23,ry:g.rng()*3});
  }
  for(const sign of [-1,1]){
    rope(g,V(sign*x,.167,z),V(sign*x,.167,-z));
    rope(g,V(x,.162,sign*z),V(-x,.162,sign*z));
    for(const side of [-1,1]){
      g.mat('wood',pine).box(side*x,-.035,sign*z,.043,.302,.043);
      g.mat('enamel',red).box(side*x,.173,sign*z,.048,.092,.048);
      g.mat('enamel',cream).box(side*x,.228,sign*z,.05,.023,.05);
      tie(g,side*x,.139,sign*z,.031);
    }
  }
  if(w===1)return;
  g.push({x:-x+.396,z:z-.119,ry:.17});
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)
    g.mat('planks',shade(pine,.84+g.rng()*.41)).box(.062*g.rng(),.021+.054*i,.078*(j-1),.676,.051,.074,{ry:.024*(g.rng()-.5)});
  for(const sign of [-1,1]){
    const j=sign*.205;
    g.mat('iron',iron).box(j,.014,0,.031,.229,.245);
    g.mat('brass',gold).sphere(j,.139,.123,.012,{seg:6,rings:4});
  }
  g.pop();
  crate(g,x-.138,.016,-z+.39,{ry:.35,s:1.23});
  barrel(g,x-.137,.02,-z+.149,{s:1.14,tint:oak});
  // A little easel with a mason's working drawing and two pegs.
  g.push({x:-x+.353,z:z+.039,ry:-.217});
  for(const sign of [-1,1])timber(g,V(.121*sign,0,0),V(.074*sign,.568,-.065),.034,oak);
  timber(g,V(0,0,-.247),V(0,.491,-.023),.032,oak);
  g.push({y:.413,z:-.015,rx:-.102});
  g.mat('planks',dark).box(0,-.134,0,.41,.272,.042);
  g.mat('fabric',cream).box(0,-.108,.017,.354,.216,.012);
  for(const sign of [-1,1]){
    g.mat('brass',gold).sphere(.149*sign,.084,.029,.014,{seg:7,rings:4});
    timber(g,V(.107*sign,.009,.025),V(0,.078,.025),.012,red);
    timber(g,V(.079*sign,-.071,.026),V(.079*sign,.011,.026),.009,dark);
    timber(g,V(.026*sign,-.071,.026),V(.026*sign,-.015,.026),.008,red);
  }
  timber(g,V(.116,-.066,.027),V(-.119,-.066,.027),.008,dark);
  timber(g,V(-.026,-.015,.027),V(.026,-.015,.027),.008,red);
  timber(g,V(-.101,.009,.027),V(.1,.009,.027),.008,dark);
  g.pop();g.pop();
}

function bay(g,w,h){
  // Repeatable 0.73-tile lift with staggered ladders, log lashings and
  // duckboards. The top guard rope droops a little between the stanchions.
  const x=w*.5+.009,z=h*.5+.008,nx=w+1,nz=h+1,top=.73;
  for(const sign of [-1,1]){
    for(let side=0;side<2;side++){
      const pt=(k,y,out=0)=>side?V(sign*(x+out),y,(k*2/nz-1)*z):V((k*2/nx-1)*x,y,sign*(z+out));
      const n=side?nz:nx;
      timber(g,pt(-.074,.501),pt(n+.074,.503),.035);
      for(let i=0;i<=n;i++){
        if(!side||i&&i<n){
          const a=pt(i,-.014),b=pt(i,top+.018);
          g.mat('wood',shade(oak,.84+.37*g.rng())).rod(a,b,.031,.026,{seg:7});
          tie(g,a.x,.472,a.z);
          g.mat('enamel',(i+side)%2?red:'#30828d').cyl(a.x,.632,a.z,.029,.029,.064,{seg:7});
          g.mat('brass',gold).cyl(a.x,.692,a.z,.03,.03,.014,{seg:7});
        }
        if(i===n)continue;
        const flip=(i+side)%2;
        timber(g,pt(i+flip,.021,.014),pt(i+1-flip,.516,.014),.029,'#ad663b');
        rope(g,pt(i,.665),pt(i+.5,.627));
        rope(g,pt(i+.5,.627),pt(i+1,.665));
      }
      if(sign<0&&side)continue;
      for(let i=0;i<2;i++){
        const shift=.032-i*.086;
        const board=shade(pine,.79+.4*g.rng());
        if(side)g.mat('planks',board).box(sign*(x+shift),.519,0,.081,.026,2*z-.181);
        else g.mat('planks',board).box(0,.523,sign*(z+shift),2*x+.136,.025,.081);
      }
    }
  }
  ladder(g,V(-x+.216,0,z+.199),V(-x+.216,.631,z+.026),.139);
}

function jib(g){
  timber(g,V(0,-.348,0),V(0,.386,0),.076);
  timber(g,V(0,.273,.155),V(0,.38,-.606),.066,pine);
  timber(g,V(0,-.194,0),V(0,.341,-.426),.046);
  for(let i=0;i<2;i++)tie(g,0,.221+i*.111,0,.052);
  for(const sign of [-1,1]){
    g.mat('iron',iron).box(.038*sign,.216,-.508,.023,.186,.104);
    g.mat('brass',gold).rod(V(.044*sign,.279,-.509),V(.062*sign,.279,-.509),.028,.028,{seg:8});
  }
  wheel(g,0,.277,-.509,.084);
  rope(g,V(0,.211,.069),V(0,.277,-.454),.012);
  g.mat('iron',iron).box(0,.227,.115,.098,.089,.102);
  pennon(g,false,0,.363,0,.353,.53,true);
}
function sling(g){
  for(let i=0;i<3;i++)g.mat('planks',shade(pine,1-i*.089)).box(.106*(i-1),0,0,.098,.032,.331);
  for(let j=0;j<2;j++)for(let k=0;k<2;k++)
    g.mat('masonry',shade('#aaa299',.8+g.rng()*.4)).box(.011,.032+j*.079,(k-.5)*.137,.254,.078,.131,{ry:.061*j});
  for(const a of [-1,1])for(const b of [-1,1])rope(g,V(.143*a,.021,.142*b),V(0,.358,0),.009);
  g.mat('brass','#cd9046').torus(0,.359,0,.036,.012,{seg:10,tubeSeg:5});
}
export function works(pack,defs){
  const emit=(name,fn)=>{
    const g=new Geo(341,{jitter:.031});fn(g);
    pack(name,{main:g.build()});
  };
  for(const size of new Set(Object.values(defs).map(b=>b.w+'x'+b.h))){
    const [w,h]=size.split('x').map(Number);
    emit('yard_'+size,g=>materials(g,w,h));
    emit('lift_'+size,g=>bay(g,w,h));
  }
  emit('mortar',g=>{
    g.mat('masonry','#9e9086').box(0,-.053,0,.208,.106,.142);
    g.mat('stone','#c1ab8d').box(.021,.043,.018,.151,.028,.109,{ry:.18});
  });
  emit('wreck',g=>{
    g.mat('wood',oak).box(0,-.045,0,.498,.09,.097);
    g.mat('planks',pine).box(.226,-.034,.046,.133,.042,.018,{ry:.064,rz:.046});
    g.mat('iron',iron).box(-.137,-.051,0,.039,.102,.109);
  });
  emit('jib',jib);emit('sling',sling);
  emit('hoist',g=>rope(g,V(0,0,0),V(0,-1,0),.011));
}
