// A battered foot and projecting stone drums carry the stair and fighting
// towers. The galleries sit above head height, inside the three-tile plot.
import {V} from '../../src/geo.js';
import {HP,ST,shade} from '../../src/kit.js';

const chalk='#e4c89c',iron='#342b32',oak='#6d3726',wine='#8e4930';
const blocks=['#b6a48b','#bca990','#e0c6a0','#b4a08c','#c4b6a1','#d1c1a5','#cbb791'];

function drum(g,house,s,front,far){
  const {gold,deep}=house;
  const body=front?.413:.37,foot=front?.526:.448;
  const z=front?.64:-1.035,n=far?12:18;
  const band=(y,a,b,h,key,col)=>g.mat(key,col).cyl(0,y,0,b,a,h,{seg:n});
  g.push({x:s*.89,z});
  g.stage(ST.base);
  band(-.11,foot,foot,.21,'masonry','#8c826e');
  band(.079,foot,body,.452,'masonry','#ad9a80');
  band(.495,body+.042,body+.034,.078,'rock',chalk);
  // Alternate the dark headers and the long stones round a staggered bed.
  g.stage(ST.walls);
  band(.55,body-.012,body-.012,2.13,'masonry','#a69882');
  const rows=far?5:13;
  const start=front?(s>0?-.543:-2.214):(s>0?.914:2.599);
  const span=2.75;
  for(let j=0;j<rows;j++){
    const count=far?4:7+(j%3===0?1:0);
    const step=span/count,h=2.073/rows;
    for(let i=0;i<count;i++){
      const theta=start+(i+(j%2?.28:.741))*step;
      const r=body+g.rng()*.013;
      const at=(a,y)=>V(r*Math.sin(a),y,r*Math.cos(a));
      const y=.574+j*h,c=blocks[(i*5+3*j+(s+1))%blocks.length];
      const a=theta-step*.483,b=theta+step*.483;
      const p=at(a,y),q=at(b,y),u=at(a,y+h-.008),v=at(b,y+h-.008);
      g.mat('rock',shade(c,.791+.156*g.rng()+.098*j/rows)).poly([p,q,v,u]);
      if(!far){
        const inside=u.clone().multiplyScalar(.935);inside.y=u.y+.002;
        const other=v.clone().multiplyScalar(.935);other.y=v.y+.002;
        g.mat('rock',c).poly([u,v,other,inside]);
      }
    }
  }
  band(1.28,body+.018,body+.031,.055,'rock',chalk);
  band(2.564,body+.007,body+.055,.147,'rock',chalk);
  band(2.706,body+.055,body+.055,.071,'planks',deep);
  band(2.777,body+.053,body+.018,.089,'rock',chalk);
  for(let i=0;i<5;i++){
    const angle=(front?0:Math.PI)+(front?s:-s)*(i*.414-.084);
    g.push({ry:angle});
    g.mat('rock',blocks[i]).box(0,2.376,body+.021,.102,.247,.078);
    g.mat('rock',chalk).box(0,2.519,body+.044,.138,.084,.103);
    if(!far)g.mat('brass',gold).sphere(0,2.741,body+.061,.019,{seg:6,rings:4});
    if(i===3||i===1&&!front){
      const y=i===1?.77:1.686;
      g.mat('rock',chalk).box(0,y-.044,body+.009,.132,.4,.043);
      g.mat('iron',iron).box(0,y,body+.036,.067,.31,.029);
      g.box(0,y+.19,body+.037,.116,.048,.031);
      if(!far)g.mat('glass','#f9cd75').box(0,y+.013,body+.052,.024,.276,.006);
    }
    g.pop();
  }
  g.pop();
}

function light(g,house,far,x,y,z,w,h){
  g.push({x,y,z});
  const head=h-w*.55;
  g.mat('wood',iron).box(0,-.026,0,w+.053,h+.049,.029);
  g.mat('glass',house.white).box(0,0,.022,w,head,.021);
  for(const side of [-1,1]){
    const cornice=[V(0,head,.034),V(side*w*.5,head,.034),V(0,h,.034)];
    g.mat('glass',house.white).poly(side<0?cornice.reverse():cornice);
    g.mat('planks',oak).box(side*(w*.5+.014),0,.026,.031,h,.034);
    g.mat('brass',house.gold).beam(V(side*w*.55,head,.046),V(0,h+.013,.046),.027,.023);
    if(!far)for(const j of [0,1])
      g.mat('iron',iron).beam(V(0,head*j*.5,.052),V(w*.485*side,head*.5*(j+.52),.052),.009,.011);
  }
  g.mat('iron',iron).box(0,0,.047,.016,h,.011);
  g.box(0,head*.683,.048,w,.022,.017);
  g.pop();
}

function bay(g,house,far){
  const {deep,silk,ridge,gold,slate}=house;
  g.stage(ST.base);
  g.mat('masonry','#ada28b').box(0,-.071,.082,1.223,.476,.237);
  for(const s of [-1,1]){
    const x=s*.458;
    g.stage(ST.base).mat('rock',chalk).box(x,.011,.141,.237,.337,.311);
    g.stage(ST.walls).mat('rock','#b7a28b').beam(V(x,.28,.173),V(x,1.679,.049),.156,.198);
    for(const y of [.326,.918,1.572])
      g.mat('rock',chalk).box(x,y,.241-.127*y,.206,.071,.176);
  }
  g.stage(ST.walls);
  g.mat('rock','#c8bb99').box(0,.382,.12,1.167,.096,.21);
  g.mat('masonry','#a99178').box(0,.478,.046,.847,1.265,.157);
  for(const s of [-1,1]){
    light(g,house,far,s*.164,.77,.127,.137,.513);
    g.mat('rock',chalk).box(s*.164,.667,.147,.27,.082,.146);
    g.mat('rock',chalk).box(s*.164,1.328,.145,.263,.077,.128);
  }
  for(const x of [-.456,0,.456]){
    g.mat('wood',oak).beam(V(x,1.263,.12),V(x,1.912,.367),.108,.109);
    g.mat('rock',chalk).box(x,1.276,.139,.138,.126,.139);
    if(!far)g.mat('planks',wine).beam(V(x,1.578,.12),V(x,1.739,.312),.071,.071);
  }
  g.stage(ST.frame);
  g.mat('wood',oak).box(0,1.798,.121,1.082,.113,.427);
  g.mat('planks',deep).box(0,1.899,.153,1.13,.164,.417);
  g.mat('brass',gold).box(0,1.915,.368,1.126,.026,.022);
  g.mat('plaster','#ffe3ae').box(0,2.049,.124,1.059,.611,.357);
  for(let i=-2;i<=2;i++){
    const x=.241*i;
    g.mat('wood',wine).box(x,1.809,.315,.064,.939,.109);
    if(!far)g.mat('brass',gold).sphere(x,1.966,.378,.023,{seg:7,rings:4});
    if(i===2)break;
    light(g,house,far,x+.12,2.146,.301,.142,.364);
    g.mat('enamel',i%2?deep:silk).box(x+.12,1.961,.352,.179,.121,.031);
    if(!far)g.mat('brass',gold).box(x+.12,1.972,.376,.069,.069,.018,{rz:Math.PI/4});
  }
  g.mat('wood',oak).box(0,2.532,.289,1.116,.096,.171);
  g.stage(ST.roof);
  // A slight kick to the eaves and a folded seam on every third tile.
  const vertex=(u,v)=>V((.617-.091*v)*u,2.623+.203*v+.056*v*v+.056*u*u,.404-.493*v);
  const n=far?4:10,m=far?2:4;
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
    const l=i*2/n-1,r=(i+1)*2/n-1,a=j/m,b=(j+1)/m;
    const p=vertex(l,a),q=vertex(r,a),s=vertex(l,b),t=vertex(r,b);
    g.mat('slate',slate[(i+j*2)%5]).poly([p,q,t,s]);
    if(i%3===0)g.mat('copper',ridge).beam(p,s,.024,.022);
    if(!j)g.mat('brass',gold).beam(p,q,.037,.039);
  }
  g.mat('wood',oak).box(0,2.575,.205,1.141,.059,.357);
}

export function donjon(g,house,far){
  for(const side of [-1,1]){
    drum(g,house,side,true,far);
    drum(g,house,side,false,far);
    g.push({x:side*1.076,z:-.2,ry:side*HP});
    bay(g,house,far);
    g.pop();
  }
  // Three narrow lights break up the long wall behind the stair hall.
  g.stage(ST.upper).push({z:-.998,ry:Math.PI});
  for(const x of [-.266,0,.266])light(g,house,far,x,3.53,.028,.165,x?.495:.756);
  g.mat('rock',chalk).box(0,3.423,.084,.896,.086,.213);
  g.mat('planks',house.deep).box(0,3.281,.033,.769,.129,.137);
  g.pop();
  g.push({z:-1.246,ry:Math.PI});
  g.mat('rock',chalk).box(0,1.81,.064,1.387,.089,.156);
  for(const x of [-.364,0,.364]){
    light(g,house,far,x,2.033,.039,.163,.492);
    g.mat('rock',chalk).box(x,1.93,.086,.273,.061,.139);
  }
  g.pop().stage(ST.roof);
}
