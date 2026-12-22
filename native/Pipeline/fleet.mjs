// The ships, in both liveries, and what stands in the water beside them. A
// hull is one mesh, tagged course by course like a building's so that she can
// grow on the slip. Her yards, sails and flags are sections of their own, set
// in the frame they turn in, with the point each hangs from in the header.
import {shipModel,wreckage,Kit,SHIP_KINDS,PLACES} from '../../src/bld/ships.js';
import {harbourPart,HARBOUR_PARTS} from '../../src/bld/harbour.js';
import {Geo} from '../../src/geo.js';

export function fleet(pack){
  for(const team of [0,1])for(const kind of SHIP_KINDS){
    const m=shipModel(kind,team,{plain:false});
    const sections={main:m.main,far:m.far};
    const rig=m.rig.map(({yard,sail,at,kind:cut,turn=0,tilt=0,free=0},i)=>{
      sections['yard'+i]=yard;sections['sail'+i]=sail;
      return {cut,at,turn,tilt,free};
    });
    const flags=m.flags.map(({at,cloth},i)=>{
      sections['cloth'+i]=cloth;
      return {at};
    });
    pack((team?'foe_':'')+kind,sections,{height:m.height,rig,flags,...PLACES[kind]});
  }
  for(const kind of HARBOUR_PARTS)pack('dock_'+kind,{main:harbourPart(kind)});
  // Iron, with a dull shine on the side that has been rubbed in the shot box.
  const ball=new Geo(1231);
  ball.mat('iron','#35363c').sphere(0,0,0,.1,{seg:12,rings:9});
  for(const enemy of [0,1])pack('shot_ball'+enemy,{main:ball.build()});
}
// On the rocks since last winter. Her gilding and what is left of her sail keep
// the desktop's own materials, unlike the other things found in the country.
export function castaway(){
  const g=new Kit(934,false);
  wreckage(g,1.75);
  return g.build();
}
