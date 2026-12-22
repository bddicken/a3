// Refit the character meshes around their existing joints. Ordinary bind-pose
// positions are already in the space of each joint. The same is true of the
// new pieces, so the bake needs no inverse bind matrices or extra renderers.
import {BufferAttribute,Group} from 'three';
import {Geo,V} from '../../src/geo.js';
import {features,face,jaw,brows,smile,blink} from './faces.mjs';
import {archery} from './flights.mjs';
import {mantle} from './mantles.mjs';
import {tack,stirrup} from './tourney.mjs';
import {body,belt,cuff,sleeve} from './doublets.mjs';
import {shield,arms,pennant,gorget,spaulder} from './armour.mjs';
import {livery} from './regalia.mjs';
import {headdress,panache,plumed,plumeHeight} from './millinery.mjs';
import {STYLE} from '../../src/styles.js';
import {tau} from './sewing.mjs';

const hats={
  carrier:'hood',builder:'straw',woodcutter:'cap',mason:'coif',farmer:'straw',sawyer:'coif',
  guard:'kettle',miller:'coif',baker:'toque',swineherd:'straw',butcher:'cap',vintner:'straw',
  fisher:'cap',miner:'leather',smelter:'leather',smith:'bandana',carpenter:'cap',tanner:'coif',
  groom:'cap',innkeeper:null,militia:'leather',axeman:'leather',spearman:'kettle',bowman:'hood',
  swordsman:'nasal',pikeman:'sallet',crossbowman:'kettle',scout:'leather',knight:'sallet'
};

function wardrobe(v,extra){
  const bones=[...v.skeleton.bones];
  for(const item of extra)if(item)bones.push(item);
  bones.push(v.carrySlot);
  return bones;
}
function pinned(part,index,lod){
  if(index<0||index>254)throw Error('Missing joint for '+part.key);
  const geometry=part.geometry,n=geometry.attributes.position.count;
  const ids=new Uint8Array(n*4),weights=new Uint8Array(n*4);
  for(let i=0;i<n;i++){ids[i*4]=index;weights[i*4]=255;}
  geometry.setAttribute('skinIndex',new BufferAttribute(ids,4));
  geometry.setAttribute('skinWeight',new BufferAttribute(weights,4,true));
  return {geometry,key:lod?'figure':part.key};
}
function remove(geometry,drop,horse,key){
  const p=geometry.attributes.position,j=geometry.attributes.skinIndex;
  const src=geometry.index?.array??Uint32Array.from({length:p.count},(_,i)=>i);
  const idx=[];
  // The original fixed stirrups sit inside a moving rider at full gallop.
  // Only cut their iron hoops, footplates and leathers on the barrel joint.
  const iron=i=>Math.abs(Math.abs(p.getX(i))-.375)<.034&&p.getZ(i)>.213&&p.getZ(i)<.381&&p.getY(i)<.002&&p.getY(i)>-.187;
  const strap=i=>Math.abs(Math.abs(p.getX(i))-.375)<.013&&Math.abs(p.getY(i)+.02)<.013&&Math.abs(p.getZ(i)-.29)<.013;
  for(let i=0;i<src.length;i+=3){
    const a=src[i],b=src[i+1],c=src[i+2],bone=j.getX(a);
    if(drop.has(bone))continue;
    if(bone===horse&&(key==='iron'&&iron(a)&&iron(b)&&iron(c)||key==='leather'&&(strap(a)||strap(b)||strap(c))))continue;
    idx.push(a,b,c);
  }
  if(!idx.length)return null;
  if(idx.length===src.length)return geometry;
  geometry.setIndex(idx);
  return geometry.toNonIndexed();
}

export function tailor(v,team,variant){
  const military=!!team||v.kind==='guard',enemy=team?.name==='Red';
  const hat=!military&&variant===3?null:hats[v.kind];
  const cloth=STYLE.pal.cloth[v.kind];
  const house=livery(enemy);
  const accent=military?house.silk:({carrier:'#e34b30',woodcutter:'#c93234',builder:'#155bad',
    farmer:'#ba3435',butcher:'#7c2231',fisher:'#0e5c85',smith:'#cb3432',carpenter:'#3c8260',
    vintner:'#97377d',tanner:'#93412e',miller:'#146790',groom:'#b04b25'}[v.kind]||cloth.tunic);
  const F={...features(v.kind,variant,hat),accent,kind:v.kind,war:military,house,enemy};
  F.heater=!!v.shield;
  F.light=!['knight','swordsman','pikeman','crossbowman','guard'].includes(v.kind);
  const makeJoint=(parent,y=0,z=0)=>{
    const b=new Group();parent.add(b);b.position.set(0,y,z);return b;
  };
  const chin=makeJoint(v.j.head),brow=makeJoint(v.j.head);
  const plume=plumed(F)?makeJoint(v.hat,plumeHeight(F)-.2,-.026):null;
  const lance=['pikeman','spearman','guard'].includes(F.kind);
  const flag=lance?makeJoint(v.j.tool,v.kind==='pikeman'?2.083:1.144,.05):null;
  const cape=mantle(v,F),bow=archery(v,F);
  const bones=wardrobe(v,[chin,brow,v.lids,v.shout,v.toolAlt,plume,flag,...(cape?.anchors||[]),...(bow?.bones||[])]);
  const at=j=>bones.findIndex(b=>b.parent===j);
  const drop=new Set([at(v.j.head),at(v.hat)]);
  const shielded=F.heater||['guard','axeman','scout'].includes(v.kind);
  const shieldAt=F.heater?at(v.shield):bones.findIndex(b=>b.parent?.parent===v.j.elL&&b.parent!==v.j.elL.children[0]);
  if(shielded)drop.add(shieldAt);
  const weapon=military&&!['bowman','crossbowman'].includes(v.kind);
  if(v.cape)drop.add(at(v.cape));
  if(weapon||bow)drop.add(at(v.j.tool));
  if(v.pads)for(const p of v.pads)drop.add(at(p));
  v.j.head.scale.set(1.56,1.43,1.458);
  function dress(list,lod){
    const parts=[];
    for(const o of list)if(o.isSkinnedMesh){
      const geometry=remove(o.geometry,drop,v.horse?at(v.horse.body):-1,o.material.name);
      if(geometry)parts.push({geometry,key:o.material.name||'figure'});
    }
    function pin(joint,draw){
      const index=bones.indexOf(joint);
      const g=new Geo(1101+index*193+variant);
      draw(g);
      for(const p of g.build())parts.push(pinned(p,index,lod));
    }
    const attach=(joint,draw)=>pin(bones[at(joint)],draw);
    attach(v.j.head,g=>face(g,F,lod));
    if(hat)attach(v.hat,g=>headdress(g,F,lod));
    if(plume)pin(plume,g=>panache(g,F,lod));
    pin(chin,g=>jaw(g,F,lod));
    pin(brow,g=>brows(g,F,lod));
    if(!lod){
      pin(v.lids,g=>blink(g,F));
      pin(v.shout,g=>smile(g,F));

    }
    if(shielded)pin(bones[shieldAt],g=>shield(g,F,lod));
    if(v.horse&&lod<2){
      attach(v.j.anL,g=>stirrup(g,lod,1));
      attach(v.j.anR,g=>stirrup(g,lod,-1));
    }
    if(v.horse)tack(v,F,lod,attach);
    if(cape){
      const g=new Geo(129+variant);cape.gown(g,lod);
      for(const p of g.build()){
        const part=pinned(p,bones.indexOf(cape.anchors[0]),lod);
        cape.skin(part.geometry,bones);
        parts.push(part);
      }
    }
    bow?.decorate(attach,pin,lod);
    if(weapon)attach(v.j.tool,g=>arms(g,F,lod));
    if(flag)pin(flag,g=>pennant(g,F,lod));
    attach(v.j.spine,g=>military?gorget(g,F,lod):body(g,F,lod));
    attach(v.j.hips,g=>belt(g,F,lod));
    for(const s of [-1,1]){
      const arm=s===1?v.j.shL:v.j.shR;
      if(v.pads)attach(v.pads[s===1?0:1],g=>spaulder(g,F,lod,s));
      attach(arm,g=>sleeve(g,F,lod,s));
      attach(s===1?v.j.elL:v.j.elR,g=>cuff(g,F,lod,s));
    }
    if(v.toolAlt)v.toolAlt.traverse(o=>{
      if(o.isMesh)parts.push(pinned({geometry:o.geometry.clone(),key:o.material.name||'wood'},bones.indexOf(v.toolAlt),lod));
    });
    return parts;
  }
  const sections={main:dress(v.near,0),far:dress(v.far,1),tiny:dress(v.dist,2)};
  function express(name,t){
    const cheer=name==='cheer',hit=name==='flinch';
    const cycle=Math.sin(t*tau);
    const call=v.shout.visible||v.open||cheer&&cycle>-.32||hit&&t<.36;
    v.lids.scale.setScalar(v.lids.visible||hit&&t<.22?1:0);
    v.shout.scale.setScalar(call?1:0);
    if(v.toolAlt)v.toolAlt.scale.setScalar(v.toolAlt.visible?1:0);
    chin.position.y=call?-.014:0;
    bow?.update(name,t);
    cape?.swing(name,t,F.cock);
    if(flag)flag.rotation.set(.112*cycle,.13+.22*Math.sin(t*tau*2),0);
    if(plume)plume.rotation.set(.057+.109*Math.sin(t*tau*2-.45)-v.j.head.rotation.x*.23,
      .069*Math.cos(t*tau),.095*cycle+.144*v.j.head.rotation.z);
    brow.rotation.z=.031*F.cock*cycle+(name==='idle'?.018*F.cock:0);
    brow.position.y=call?.006:hit||name==='fight'?-.007:.0015*cycle;
  }
  return {bones,sections,express};
}
