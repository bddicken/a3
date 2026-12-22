// Tabletop studies in the map room. Use the same shaders and textures as
// the surrounding world, with a cut edge so the ground can be turned over.
import {PlaneGeometry,Float32BufferAttribute} from 'three';
import {Geo,V} from '../../src/geo.js';
import {scaffoldModel,propModel} from '../../src/buildings.js';
import {stoneModel} from '../../src/nature.js';
import {mulberry32} from '../../src/noise.js';

export const propKeys=['barrel','crate','sacks','cart','haycart','logpile','firewood',
  'choppingblock','planks','stoneblocks','haystack','fence','trough','ladder'];
export const finishes=[
  ['plaster','#fff3da'],['masonry','#d8c2ab'],['rock','#d1cdc1'],['bark','#a9876d'],
  ['wood','#926d49'],['planks','#b09a84'],['roofTile','#fff3dc'],['thatch','#f6d589'],
  ['shingle','#ae8a68'],['slate','#8493a6'],['fabric','#a93628'],['iron','#8a8d92']
];

function sheet(key,size,resolution,vertex){
  const geometry=new PlaneGeometry(size,size,resolution,resolution).rotateX(-Math.PI/2);
  const {position:p,uv}=geometry.attributes;
  const colors=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    const [h,r,g,b,u,v]=vertex(x,z);
    p.setY(i,h);colors.push(r,g,b);
    uv.setXY(i,u??x*.78,v??z*.78);
  }
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return {key,geometry};
}

// The water carries shallow depth in green, a sheltered fetch in red,
// and distance to the irregular shore in the first UV coordinate.
function skirt(g,level,base){
  g.mat('soil','#76563e').box(0,0,0,5.999,base,5.999);
  for(const s of [-1,1])for(let axis=0;axis<2;axis++){
    const edge=(t,high)=>{
      const x=axis?s*3:-s*t,z=axis?s*t:s*3;
      return V(x,high?level(x,z):0,z);
    };
    for(let j=0;j<96;j++){
      const a=j/16-3,b=a+.0625;
      g.mat('soil','#987757').poly([edge(a,false),edge(a,true),edge(b,true),edge(b,false)]);
    }
  }
}
function inlet(g,rnd,plants){
  const coast=(x,z)=>2.16-Math.hypot(.88*x,1.132*z)+.121*Math.sin(2.3*z+x)+.097*Math.cos(4*x-z);
  const level=(x,z)=>Math.max(.095,.426-.29*Math.max(-.56,coast(x,z))+.035*Math.sin(x*6.14+z)*Math.cos(z*5));
  const sand=sheet('soil',6,96,(x,z)=>{
    const s=Math.min(1,Math.max(0,.53+coast(x,z)*3));
    return [level(x,z),1-.24*s,.923-.27*s,.72-.24*s];
  });
  const lake=sheet('sea',5.84,80,(x,z)=>{
    const d=Math.max(0,coast(x,z));
    return [.426,.05,1-.72*Math.min(1,d*.641),.7,d*3.5,0];
  });
  skirt(g,level,.083);
  for(let i=0;i<93;i++){
    const a=rnd()*2*Math.PI;
    const x=Math.cos(a)*2.407,z=Math.sin(a)*1.932;
    const r=.042+.232*rnd()**3;
    g.mat('rock',i%3?'#b9b09a':'#9d9085').blob(x,.423-.29*coast(x,z),z,r,{sy:.73,ry:a,sz:.8});
  }
  for(const heading of [.59,2.039,2.817,4.487])for(let i=0;i<5;i++){
    const a=heading+(rnd()-.5)*.45;
    const x=Math.cos(a)*(2.423+.238*rnd()),z=Math.sin(a)*(1.887+.25*rnd());
    plants.push(x,level(x,z),-z);
  }
  return [...g.build(),sand,lake];
}

function terrain(kind,plants){
  const g=new Geo(321,{jitter:.061}),rnd=mulberry32(793);
  if(kind==='water')return inlet(g,rnd,plants);
  const middle=z=>.53*Math.sin(.974*z+.21);
  const surface=(x,z)=>.339+.058*Math.sin(1.381*x+z)*Math.cos(z*2.18)+.018*Math.sin(5*x-3*z);
  const land=sheet('grass',6,96,(x,z)=>{
    const k=Math.sin(2*x+z)*Math.cos(z-.814*x);
    return [surface(x,z),.533+.223*k,.719+.171*k,.287+.058*k];
  });
  skirt(g,surface,.233);
  const layers=[land];
  if(kind==='road'){
    for(let j=0;j<30;j++)for(let i=-3;i<=3;i++){
      const z=(j+.5)/5-3,x=middle(z)+i*.226-.027*(j%2);
      const h=surface(x,z);
      g.mat('road',Math.abs(i)===3?'#c1a68d':'#f6e2bc');
      g.box(x,h-.064,z,.218,.103+.015*rnd(),.196,{ry:.071*(rnd()-.5)});
    }
  }
  if(kind==='yard'){
    const patch=new PlaneGeometry(5,4,56,48).rotateX(-Math.PI/2);
    const {position:p,uv}=patch.attributes;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      const d=Math.hypot(x/2.17,z/1.646)+.038*Math.sin(x*7+z)*Math.cos(3*z);
      p.setY(i,surface(x,z)+Math.min(.023,(1-d)*.36)+.009*(rnd()-.5));
      uv.setXY(i,x,z);
    }
    patch.computeVertexNormals();
    layers.push({key:'soil',geometry:patch});
  }
  for(let i=0;i<172;i++){
    const x=(rnd()-.5)*5.7,z=(rnd()-.5)*5.7;
    if(kind==='road'&&Math.abs(x-middle(z))<.82)continue;
    if(i<88&&(kind!=='yard'||Math.hypot(x/2.34,z/1.82)>1)&&Math.max(Math.abs(x),Math.abs(z))<2.66)
      plants.push(x,surface(x,z),-z);
    g.mat('rock',i%2?'#ab987f':'#e0d8ba').blob(x,surface(x,z),z,.011+.086*rnd()**4,
      {detail:0,sx:1.32,sy:.61,ry:rnd()*5});
  }
  return [...g.build(),...layers];
}

export function specimens(pack){
  pack('scaffold',{main:scaffoldModel(3,3,1.5).parts});
  pack('fieldstone',{main:stoneModel(91,.16).parts});
  for(const key of propKeys)pack('prop_'+key,{main:propModel(key).parts});
  for(const [k,tint] of finishes){
    const g=new Geo(929,{jitter:0});
    g.mat(k,tint).box(-.627,0,0,1,1,1);
    g.sphere(.619,.557,0,.557,{seg:54,rings:32,uv:[3.5,1.75]});
    pack('finish_'+k,{main:g.build()});
  }
  for(const key of ['meadow','road','yard','water']){
    const plants=[];
    pack('ground_'+key,{main:terrain(key,plants)},{plants});
  }
  const g=new Geo(747);
  g.mat('soil','#96704d').box(0,-.117,0,1,.138,1);
  pack('plot_soil',{main:g.build()});
}
