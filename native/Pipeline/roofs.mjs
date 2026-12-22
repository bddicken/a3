// The roof is often the only part of a shop visible from play height.
// Each plan describes the existing wall plate, measured in tiles. Keep those
// walls and the original interior carpentry. Lay a new roof over the same plan.
import {Geo,V} from '../../src/geo.js';
import {HP,ST,shade} from '../../src/kit.js';

const glazes={
  hearth:['#be4221','#d65b26','#dd6431','#e57836','#b43623','#ee8541'],
  reef:['#1a6377','#277182','#287b81','#2b8996','#235670','#4a969d'],
  ruby:['#842339','#a72d35','#b33a37','#c1413b','#9b263c','#dd513a'],
  midnight:['#293b5d','#39496c','#3b5881','#4d6591','#244560','#606e88'],
  pear:['#365b4d','#437359','#4e7850','#647d49','#526639','#708c55'],
  chestnut:['#89402c','#a7512a','#c45e37','#b6552c','#9c5029','#c96932'],
  honey:['#d19840','#dcab5c','#e3b765','#eac170','#bb8743','#ebc078'],
  copper:['#2f7d76','#438b77','#35867c','#509d8d','#357265','#5ba28b']
};
const rafters='#532a1e',trim='#efbb69',iron='#332733';
// x y z, span along the ridge, depth across it, rise, glaze, orientation
const roofs={
  storehouse:[[0,1.37,-.14,2.44,2,1.02,'hearth']],
  school:[[0,.84,-.2,2.2,1.25,.72,'reef']],
  inn:[[0,1.19,-.45,2.34,1.64,.95,'ruby']],
  townhall:[[0,1.44,-.42,2.44,1.7,1.08,'midnight']],
  woodcutter:[[-.2,.82,-.16,1.22,1.04,.64,'pear']],
  sawmill:[[0,.84,-.14,2.74,1.19,.52,'chestnut']],
  farm:[[-.52,.76,-.16,1.5,1.12,.78,'honey'],[.86,.63,-.2,1.3,1,.58,'chestnut',true]],
  quarry:[[-.3,.64,-.2,1.04,.94,.5,'midnight']],
  bakery:[[.12,.72,-.25,1.3,1,.6,'hearth']],
  pigfarm:[[-.45,.54,-.4,1.9,.9,.5,'honey']],
  butcher:[[.1,.69,-.28,1,1.36,.62,'ruby',true]],
  fishery:[[.2,.71,-.38,1.08,.8,.5,'reef']],
  vineyard:[[0,.61,-.5,1,.8,.48,'ruby']],
  smelter:[[.33,.62,-.3,1.04,.8,.44,'midnight']],
  mint:[[0,.79,-.33,1.5,1,.56,'copper']],
  tannery:[[.3,.64,-.4,1.1,.9,.46,'chestnut']],
  weaponsmith:[[.3,.68,-.3,1.2,1,.5,'ruby']],
  armorsmith:[[.3,.66,-.25,1.05,1.2,.62,'midnight',true]],
  weaponshop:[[0,.62,-.25,1.8,1,.5,'pear']],
  armorshop:[[.1,.7,-.28,1.5,.95,.62,'reef']],
  stables:[[0,.61,-.3,2.6,.9,.5,'honey']],
  siegeshop:[[0,.9,-.375,2.8,.93,.5,'midnight']]
};
export function refit(kind,parts){
  if(!roofs[kind]&&!['watchtower','barracks','market','mill','palace','chapel'].includes(kind))return parts;
  // Filter complete triangles. Keep the door canopies, little side sheds and
  // other fittings that are below the principal roof, including chimney pots.
  return parts.filter(({geometry:g,key})=>{
    const p=g.attributes.position,idx=[];
    const tile=['shingle','roofTile','thatch'].includes(key);
    const inRoof=(x,y,z)=>{
      if(kind==='palace'&&((x>.0&&x<1.07&&z>.006&&z<1.13&&y>2.435)||(x<-1.262&&z>-.073&&y>2.34)||y>3.38))return true;
      if(kind==='chapel'&&y>1.809&&x<.051&&z>.113)return true;
      if(kind==='inn'&&key==='wood'&&y>2.156&&Math.abs(z+.45)<.16)return true;
      if(kind==='school'&&y>1.61&&Math.abs(x)<.35&&Math.abs(z+.2)<.35)return true;
      if(kind==='townhall'&&y>2.91&&Math.abs(x)<.36&&Math.abs(z+.42)<.36)return true;
      if(kind==='watchtower'&&y>2.85)return true;
      if(kind==='market'&&(y>1.03||tile&&y>.9))return true;
      if(kind==='barracks'&&x<-.44&&y>2.21&&z>-.48)return true;
      if(kind==='mill'&&y>2.03&&Math.abs(z+.2)<.66&&tile)return true;
      if(!tile)return false;
      return roofs[kind]?.some(([ox,oy,oz,w,d,h,_,turned])=>{
        let u=Math.abs(x-ox),v=Math.abs(z-oz);
        if(turned)[u,v]=[v,u];
        const distance=y-oy-h*(1-2*v/d);
        return u<=w/2+.16&&v<=d/2+.21&&distance>-.09&&distance<.275;
      });
    };
    for(let i=0;i<p.count;i+=3) {
      const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3;
      const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3;
      const z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;
      if(!inRoof(x,y,z))idx.push(i,i+1,i+2);
    }
    if(idx.length!==p.count)g.setIndex(idx);
    return idx.length>0;
  });
}

function lay(g,far,[x,y,z,w,d,h,tone,turned],enemy){
  const straw=tone==='honey',color=glazes[enemy&&tone==='reef'?'ruby':tone];
  const r=h*(straw?1.06:1.024),W=w*.5+.111,D=d*.5+.107;
  const drop=.096*h/(d*.5);
  const rows=far?4:Math.round(Math.hypot(r+drop,D)/.115),cols=Math.max(7,Math.round(2*W/.127));
  // The rafters lift at the verge. Both planes share the same waving ridge.
  const curve=(a,t)=>.023*Math.sin(2.7*a+2)+.036*a*a+.018*Math.sin(8*a+1)*t*t;
  const roof=(a,t,lift=0)=>V(a*W*(1+.021*t*t),r*(1-t)-t*drop+curve(a,t)+.014*t*t+lift,t*D);
  const band=(a,b,width,color,key='wood')=>g.mat(key,color).rod(a,b,width,width,{seg:far?4:7,open:true});
  g.push({x,y,z,ry:turned?HP:0});
  g.stage(ST.roof);
  for(const side of [0,Math.PI]){
    g.push({ry:side});
    // The edges roll up over a thick, dark carved fascia.
    for(let i=0;i<(far?4:12);i++){
      const a=i/(far?2:6)-1,b=(i+1)/(far?2:6)-1;
      g.mat('wood',rafters).poly([roof(-a,0,-.015),roof(-b,0,-.015),roof(-b,1,-.023),roof(-a,1,-.023)]);
      const lip=straw?.104:.045;
      g.mat(straw?'thatch':'wood',straw?'#e4b664':rafters).poly([roof(a,1,-.048),roof(b,1,-.048),roof(b,1,lip),roof(a,1,lip)]);
      if(!far){
        band(roof(a,1,-.034),roof(b,1,-.034),.018,iron);
        band(roof(a,1,.009),roof(b,1,.009),.009,trim,'paint');
      }
    }
    for(const s of [-1,1]) {
      const end=roof(s,1,-.019);
      g.mat('wood',rafters).beam(roof(s,0,.016),end,.068,.099);
      if(!far){
        band(roof(s*1.018,0,.045),roof(s*1.018,1,.036),.014,trim,'paint');
        g.mat('brass',trim).sphere(end.x,end.y,end.z,.038,{seg:7,rings:4});
      }
    }
    if(straw&&!far){
      // Staggered combs of water reed. Only the bottom of each bundle
      // projects from the layer above. Broken ends catch the low sunlight.
      for(let layer=0;layer<5;layer++){
        const N=cols*3,a=layer*.191,b=(layer+1)*.191;
        for(let i=0;i<N;i++){
          const u=(i+g.rng()*.47+.22)/N*2-1;
          const f=b+g.rng()*.064;
          const col=shade(color[Math.floor(g.rng()*color.length)],.728+.213*f+.17*g.rng());
          const A=roof(u+.011,a,.047),B=roof(u,f,.094);
          const M=roof(u-.008,f,.064);
          g.mat('paint',col).rod(A,B,.032,.042+g.rng()*.018,{seg:5});
          if(i%3!==0)g.mat('paint',shade(col,.81)).rod(B,M.clone().add(V(.007,-.052,.029)),.026,.006,{seg:4});
          if(layer===0&&i%2===0)band(roof(u,.134,.13),roof(u+.032,.196,.142),.009,rafters);
        }
      }
      for(const k of [.144,.184])band(roof(-1,k,.154),roof(1,k,.154),.009,rafters);
    }else for(let j=0;j<rows;j++){
      const t=j/rows,T=(j+1)/rows;
      const N=far?6:cols;
      const shift=j%2?-.5:0;
      for(let i=0;i<N+(j%2);i++){
        const a=Math.max(-1,2*(i+shift)/N-1),b=Math.min(1,2*(i+1+shift)/N-1),mid=(a+b)*.5;
        const rand=g.rng(),c=shade(color[Math.floor(rand*color.length)],(.92+.16*g.rng())*(.97+j*.009));
        const lip=(far?.046:.052+.012*g.rng())+(straw?.043:0);
        const yt=.021+(straw?.041:0);
        const u=T+(far?0:(g.rng()-.24)*.013);
        const A=roof(a,t,yt),B=roof(b,t,yt),C=roof(b,u,lip),D=roof(a,u,lip);
        if(far){
          g.mat('glaze',c).poly([A,D,C,B]);
          g.mat('glaze',shade(c,.6)).poly([C,D,roof(a,T,.008),roof(b,T,.008)]);
        }else{
          const M=roof(mid,u+.011,lip+.006),P=roof(mid,t,yt+.007);
          // Clipped ends on split slates, convex lips on pantiles.
          const apron=shade(c,.63),overhang=straw?.063:.011;
          g.mat('glaze',c).poly([A,D,M,P]);
          g.mat('glaze',shade(c,.94)).poly([P,M,C,B]);
          g.mat('glaze',apron).poly([D,roof(a,u,overhang),roof(mid,u+.011,overhang),M]);
          g.mat('glaze',apron).poly([M,roof(mid,u+.011,overhang),roof(b,u,overhang),C]);
          g.mat('glaze',shade(c,.68)).poly([B,C,roof(b,u,overhang)]);
        }
      }
    }
    g.pop();
  }
  const caps=far?6:Math.floor(w/.134);
  for(let j=0;j<caps;j++){
    const a=2*j/caps-1,b=2*(j+1)/caps-1;
    const u=roof(a*1.027,0,straw?.08:.05),v=roof(b*1.027,0,straw?.08:.05);
    v.x+=.012;
    const rad=straw?.1:.051;
    g.mat('glaze',shade(color[3],.94+.17*g.rng())).rod(u,v,rad*.93,rad*1.17,{seg:far?5:9});
    if(!far&&j%3===0)g.mat('brass',trim).torus(u.x,u.y,u.z,rad*1.13,.009,{ry:HP,seg:10,tubeSeg:4});
  }
  for(const side of [-1,1]){
    const p=roof(side*1.03,0,.05);
    g.mat('wood',rafters).rod(p.clone().add(V(-side*.139,-.084,0)),p.clone().add(V(.006*side,.086,0)),.032,.027,{seg:7});
    g.mat('brass',trim).sphere(p.x,p.y+.088,0,.039,{seg:7,rings:4});
  }
  g.pop();
}
export function roofscape(kind,enemy,far){
  const g=new Geo(881+kind.charCodeAt(0));
  for(const plan of roofs[kind]||[])lay(g,far,plan,enemy);
  return g.build();
}
