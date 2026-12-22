// Offline geometry compiler. Preserve the campaign's exact tile footprints and
// skeletal animation, and store only meshes and sampled poses in the player.
import {courses} from './joinery.mjs';
import {dragon} from './drake.mjs';
import {projectile} from './flights.mjs';
import {animals} from './fieldlife.mjs';
import {fleet,castaway} from './fleet.mjs';
import {cabinet} from './hall.mjs';
import {roadside} from './wayside.mjs';
import {brazier} from './braziers.mjs';
import {crown,cropCrown,crownKinds} from './regalia.mjs';
import {refit,roofscape} from './roofs.mjs';
import {guild,mechanisms,profile} from './guild.mjs';
import {tailor} from './costume.mjs';
import {record,repertoire} from './performance.mjs';
import {additions,shipDetails} from './details.mjs';
import * as T from 'three';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {works} from './yard.mjs';
import {buildingModel} from '../../src/buildings.js';
import {BUILDINGS,RES,SOLDIERS,STATIONS} from '../../src/world.js';
import {TEAMS} from '../../src/battle.js';
import {rockModel} from '../../src/nature.js';
import {campModel,CAMP_KINDS} from '../../src/camp.js';
import {stationModel,STATION_KINDS} from '../../src/stations.js';
import {cargo} from './cargo.mjs';
import {makeVillager,VILLAGER_KINDS,clearPeopleCache} from '../../src/people.js';
import {STYLE} from '../../src/styles.js';
import {mulberry32} from '../../src/noise.js';
import {Geo,weld} from '../../src/geo.js';
import {setLivery} from '../../src/bld/livery.js';
import {wallExtras} from '../../src/bld/castle.js';
import {curtain} from './curtain.mjs';
import {specimens} from './specimens.mjs';

Math.random=mulberry32(65);
const out=fileURLToPath(new URL('../Assets/Resources/Baked/',import.meta.url));
mkdirSync(out,{recursive:true});
const dataOf=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const byte=x=>Math.min(255,Math.max(0,Math.round(x*255)));
const rgb=x=>byte(new T.Color(x,0,0).convertLinearToSRGB().r);
const srgb=Array.from({length:4097},(_,i)=>rgb(i/4096));
// The spare byte in each architectural vertex records its build stage. Weld
// after tagging so a joint shared by the rafters and tiles can still separate
// during construction. Remove orphaned vertices from replaced roof sections.
function prepare(part,staged) {
  let g=part.geometry;
  if(g.attributes.skinIndex&&g.index)return g;
  if(staged&&part.stageEnds){
    g.setAttribute('course',new T.BufferAttribute(courses(g,part.stageEnds),1));
  }
  if(g.index)g=g.toNonIndexed();
  return weld(g,1e-5);
}
function pack(name, sections, meta={}, motion=[]) {
  const buffers=[];
  const entries=[];
  for (const [label,parts] of Object.entries(sections)) {
    if(!parts) continue;
    for(const part of parts) {
      const key=part.key,g=prepare(part,label==='main'&&meta.height);
      const {position:p,normal:n,uv,color,skinIndex:j,skinWeight:w}=g.attributes;
      if(!p.count) continue;
      const vertices=Buffer.alloc(p.count*(j?44:32));
      const f=new Float32Array(vertices.buffer,vertices.byteOffset,vertices.length/4);
      for(let i=0,k=0;i<p.count;i++,k+=j?11:8) {
        const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
        // A slight bell curve in the eaves, with an exaggerated kick at
        // the corners. Apply the same warp across windows, tiles and trim.
        const bend=meta.bend&&!label.startsWith('wheel')?Math.max(0,y-.58):0;
        f[k]=x*(1+.027*bend);
        f[k+1]=y+bend*(.059*x*x+.017*z*z-.019);
        f[k+2]=-z*(1+.022*bend);
        f[k+3]=n.getX(i); f[k+4]=n.getY(i); f[k+5]=-n.getZ(i);
        const wave=key==='flag'&&g.attributes.aWave;
        // Flags use the UV pair for wave amplitude and distance along the cut.
        f[k+6]=wave?Math.hypot(wave.getX(i),wave.getZ(i)):key==='flag'?0:uv?.getX(i)||0;
        f[k+7]=wave?wave.getW(i):key==='flag'?0:uv?.getY(i)||0;
        if(j) {
          for(let a=0;a<4;a++) {
            vertices[k*4+32+a]=j.array[i*4+a];
            vertices.writeUInt16LE(Math.round(w.getComponent(i,a)*65535),k*4+36+a*2);
          }
        }
      }
      // Store colors separately, in sRGB to preserve shadow precision.
      const colors=Buffer.alloc(p.count*4,255);
      if(color) for(let i=0;i<p.count;i++) for(let a=0;a<3;a++)
        colors[4*i+a]=srgb[Math.min(4096,Math.max(0,Math.round(color.getComponent(i,a)*4096)))];
      if(g.attributes.course)for(let i=0;i<p.count;i++)colors[i*4+3]=g.attributes.course.getX(i);
      const idx=g.index?Uint32Array.from(g.index.array):null;
      entries.push({label,key,count:p.count,indices:idx?.length||0,skin:!!j});
      buffers.push(vertices,colors);
      if(idx) buffers.push(dataOf(idx));
    }
  }
  const header=Buffer.from(JSON.stringify({...meta,entries}));
  const size=Buffer.alloc(4);size.writeInt32LE(header.length);
  writeFileSync(out+name+'.bytes',Buffer.concat([size,header,...buffers,...motion]));
}
function structure(kind,team=0) {
  if(kind==='wall'||kind==='palisade'){
    pack(kind,{main:curtain(kind,'bay',kind==='wall'?5:0)},{height:kind==='wall'?1.84:1.56});
    return;
  }
  setLivery(team);
  const m=buildingModel(kind,{lods:true});
  setLivery(0);
  const bend=!BUILDINGS[kind]?.ring&&!['mill','catapult','ram','keep','bastion','palace','chapel','battery'].includes(kind);
  const assemble=(list,far)=>[
    ...refit(kind,cropCrown(kind,list)),...roofscape(kind,team,far),
    ...(!far?additions(kind,team):[]),...guild(kind,team,far),...crown(kind,team,far)
  ];
  const sections={main:assemble(m.parts,false),far:assemble(m.far||m.parts,true)};
  const spin=mechanisms(kind,team,m.spin||[]).map(({parts,axis,at,speed,arc,offset,aim},i)=>{
    if(kind==='catapult'){
      sections.stone=parts.filter(p=>p.key==='rock');
      parts=parts.filter(p=>p.key!=='rock');
    }
    sections['wheel'+i]=parts;
    return {axis,at,speed,arc,offset,aim};
  });
  // Livery-aware models already have their own palettes. Recolour only the
  // earlier trade kit shared by the two sides.
  if(team&&!crownKinds.has(kind))for(const {key,geometry} of Object.values(sections).flatMap(list=>list||[])){
    const c=geometry.attributes.color;
    if(!c)continue;
    for(let i=0;i<c.count;i++){
      const r=c.getX(i),g=c.getY(i),b=c.getZ(i);
      if(b<r*1.3||b<g*1.1)continue;
      if(key==='shingle'){
        const l=(r+g+b)/3;c.setXYZ(i,l*.62,l*.5,l*.58);
      }else c.setXYZ(i,b*.92,g*.4,r*.6);
    }
  }
  const height=profile[kind]||({bastion:6.4,keep:7.35,gate:2.98,walltower:4.54})[kind]||m.height;
  const smoke=kind==='keep'?null:m.smoke;
  pack((team?'foe_':'')+kind,sections,{height,smoke,spin,bend,...(m.stacks?{stacks:m.stacks.flat()}:{})});
}
const special={
  builder:['pave','dig'],woodcutter:['plant'],farmer:['sow','bind'],vintner:['pick'],fisher:['fish'],
  groom:['dig'],swineherd:['scatter'],innkeeper:['serve'],carrier:['take','putdown']
};
for(const [kind,s] of Object.entries(STATIONS)) (special[BUILDINGS[kind].worker]??=[]).push(s.anim);
const mats=new Proxy({}, {get(table,k){return table[k]??=(Object.assign(new T.MeshStandardMaterial(),{name:k}));}});
// The game's horse is a mount, not one of the hand-carried goods (which
// would yield a sack). Isolate the groomed animal and tack on its own rig
// for the library, reusing the cavalry's exact footfalls and idle motion.
function courser(v,rig,variant,meta,motion){
  const mount=new Set();
  v.horse.mount.traverse(o=>mount.add(o));
  const keep=rig.bones.map(b=>mount.has(b)||mount.has(b.parent));
  if(!keep.some(Boolean))throw Error('Missing equine skeleton');
  const sections={};
  for(const [label,parts] of Object.entries(rig.sections)){
    sections[label]=[];
    for(const part of parts){
      const g=part.geometry;
      const joints=g.attributes.skinIndex;
      const indices=[];
      for(let i=0;i<(g.index?.count??joints.count);i+=3){
        const j=g.index?.getX(i)??i;
        if(keep[joints.getX(j)])indices.push(j,g.index?.getX(i+1)??i+1,g.index?.getX(i+2)??i+2);
      }
      if(indices.length)sections[label].push({key:part.key,geometry:g.clone().setIndex(indices).toNonIndexed()});
    }
  }
  const chosen=(_,i)=>['idle','walk','charge','cheer'].includes(meta.clips[i].name);
  pack('folk_horse'+variant,sections,{...meta,clips:meta.clips.filter(chosen)},motion.filter(chosen));
}
function figure(kind,variant,team) {
  const v=makeVillager(kind,variant,mats,STYLE.pal,team);
  const rig=tailor(v,team,variant);
  const actions=repertoire(kind,!!team||kind==='guard',special[kind]||[]);
  const {motion,meta}=record(v,rig,variant,actions,mats);
  pack('folk_'+kind+variant,rig.sections,meta,motion);
  if(kind==='scout'&&variant<2||kind==='knight'&&variant>=2)courser(v,rig,variant,meta,motion);
  clearPeopleCache();
}
if(process.argv.includes('--fleet')){
  fleet(pack);pack('camp_wreck',{main:castaway()});
  for(const kind of ['shipyard','battery','quay'])structure(kind);
  for(const kind of ['shipyard','battery'])structure(kind,1);
  works(pack,BUILDINGS);
  process.exit(0);
}
if(!process.argv.includes('--folk')&&!process.argv.includes('--dragon')){
  for(const k of RES)pack('load_'+k,{main:cargo(k)});
  if(process.argv.includes('--cargo'))process.exit(0);
}
if(process.argv.includes('--dragon')){
  for(const team of [0,1])dragon(pack,team);
  process.exit(0);
}
if(!process.argv.includes('--folk')) {
  for(const team of [0,1])dragon(pack,team);
  for(const kind of [...Object.keys(BUILDINGS),'catapult','ram']) structure(kind);
  for(const kind of ['dragonfarm','watchtower','bastion','keep','walltower','gate','barracks','chapel','palace','weaponsmith','inn','stables','shipyard','battery','catapult','ram']) structure(kind,1);
  for(const kind of ['wall','palisade']) {
    for(const end of ['post','run'])pack(kind+end,{main:curtain(kind,end)});
    for(let i=0;i<(kind==='wall'?5:2);i++)pack(kind+'bay'+i,{main:curtain(kind,'bay',i)});
    if(kind==='wall')pack('foe_wall',{main:curtain(kind,'bay',5,true)},{height:1.84});
  }
  const walls=wallExtras();
  for(const part of ['rubble','wreck','brokenRun','brokenSlant'])pack('wall_'+part,{main:walls[part]});
  for(let i=0;i<8;i++) pack('rock'+i,{main:rockModel(i).parts});
  for(const k of CAMP_KINDS) pack('camp_'+k,{main:[...k==="ship"?[]:k==='wreck'?castaway():campModel(k).parts,...(['ship','boat'].includes(k)?shipDetails(k):[])]});
  for(const k of STATION_KINDS) pack('bench_'+k,{main:stationModel(k).parts});
  roadside(pack);animals(pack);cabinet(pack);fleet(pack);
  pack('brazier',{main:brazier()});
  works(pack,BUILDINGS);
  const paving=new Geo(214);
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)
    paving.mat("stone",["#c5ac8c","#b8987b","#dfc5a8"][(i+j*2)%3]).box((j-1)*.235+(i%2)*.07,.04,(i-1.5)*.245,.222,.09,.227);
  pack('road',{main:paving.build()});
  specimens(pack);
  for(const key of ['arrow','bolt','stone'])for(const enemy of [false,true])
    pack('shot_'+key+(enemy?1:0),{main:projectile(key,enemy)});
}
if(!process.argv.includes('--land')) for(const k of VILLAGER_KINDS) {
  for(let i=0;i<4;i++) figure(k,i,SOLDIERS[k]?TEAMS[i%2]:k==='guard'?TEAMS[0]:null);
  console.log('Animated',k);
}
