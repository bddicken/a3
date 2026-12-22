// Stable references from the browser library. Pair models by their number,
// not their position in the list (B-40 appears before B-38, for instance).
import {rolldown} from 'rolldown';
import {fileURLToPath} from 'node:url';
import {VILLAGER_KINDS} from '../../src/people.js';
import {STATION_KINDS} from '../../src/stations.js';
import {RES} from '../../src/world.js';
import {SHIPS} from '../../src/hulls.js';
import {propKeys,finishes} from './specimens.mjs';

const buildings=[
  'storehouse','woodcutter','sawmill','quarry','farm','scaffold','mill','bakery','pigfarm','butcher',
  'vineyard','fishery','inn','coalmine','ironmine','goldmine','smelter','mint','tannery','weaponshop',
  'armorshop','weaponsmith','armorsmith','stables','siegeshop','school','barracks','watchtower','townhall',
  'market','wall','gate','walltower','bastion','keep','palace','chapel','catapult','ram','palisade','dragonfarm',
  'shipyard','battery','quay'
];
const pieces=list=>list.map(k=>'piece:'+k);
const keys={
  B:buildings.map(k=>(k==='scaffold'?'piece:':k==='catapult'||k==='ram'?'other:':'building:')+k),
  V:VILLAGER_KINDS.map(k=>'person:'+k),
  D:['other:dragon','other:dragon','other:hatchling','other:egg'],
  S:Object.keys(SHIPS).map(k=>'other:'+k),
  T:pieces(['oakA0','oakA1','oakB0','oakB1','pine0','pine1','oakA2','oakA3','oakB2','oakB3',
    'birch0','birch1','birch2','poplar0','poplar1','pine2','pine3','shrub0','shrub1','shrub2']),
  R:pieces(['rock0','rock1','rock2','fieldstone','rock3','rock4','rock5','rock6','rock7']),
  G:['plot:meadow','plot:flowers','plot:young','plot:ripe'],
  P:pieces([...propKeys.map(k=>'prop_'+k),...STATION_KINDS.map(k=>'bench_'+k),
    'camp_tent','camp_fire','camp_standard','camp_stakes','camp_supplies']),
  C:RES.filter(k=>k!=='horse').map(k=>'goods:'+k),
  E:pieces(['ground_meadow','ground_road','ground_yard','ground_water']),
  M:pieces(finishes.map(([key])=>'finish_'+key))
};

function icon(key,look){
  const [group,k]=key.split(':');
  if(group==='person'||k==='dragon')return 'folk_'+k+look;
  if(SHIPS[k])return k;
  if(group==='goods')return 'load_'+k;
  if(group==='plot')return {meadow:'pasture',flowers:'poppies',young:'sprout',ripe:'wheat'}[k];
  if(k==='egg'||k==='hatchling')return k+look;
  if(group==='other'&&k!=='catapult'&&k!=='ram')return 'camp_'+k;
  return k;
}

function row(id,title,key){
  if(!key)throw Error('No native model registered for '+id+' '+title);
  const look=Number(id==='D-02');
  return {id,title,key,look,icon:icon(key,look)};
}

export async function catalogue(){
  // Evaluate the library locally using the same Vite constant as the game.
  // Only metadata crosses to WebKit. The scene and meshes stay in Unity.
  const bundle=await rolldown({
    input:fileURLToPath(new URL('../../src/assets.js',import.meta.url)),
    transform:{define:{'import.meta.env.BASE_URL':'"./"'}}
  });
  let compiled;
  try{compiled=await bundle.generate({format:'es'});}finally{await bundle.close();}
  const {ASSETS,GROUPS}=await import('data:text/javascript;base64,'+Buffer.from(compiled.output[0].code).toString('base64'));
  const register=GROUPS.map(([group,name])=>({
    name,items:ASSETS.filter(a=>a.group===group).map(a=>row(a.id,a.name,keys[group][Number(a.id.slice(2))-1]))
  }));
  register.push({name:'Harbour & country',items:[
    ['other:ship','Royal Venture'],['other:boat','Fishing boat'],['other:cart','Supply cart'],
    ['other:stones','Standing stones'],['other:ruin','Ruins'],['piece:lamppost','Lantern post'],
    ['piece:brazier','Brazier'],['piece:jib','Derrick'],['person:horse','Saddled horse']
  ].map(([key,name],i)=>row('N-'+String(i+1).padStart(2,'0'),name,key))});
  return register;
}
