// The browser and native player share the entire skin, including the rider.
// Only the material response and handedness change on the way to HDRP.
import {dragonModel,eggModel} from '../../src/dragon/model.js';
import {J,MOUTH,WING,TAIL} from '../../src/dragon-pose.js';

// Short chains of capsules follow the live skeleton for picking. Leave
// daylight between the wing tips so buildings below are still selectable.
function targets(){
  const targets=[];
  function point(j,[x,y,z],width,link=0){
    return targets.push({j,p:{x,y,z:-z},width,link})-1;
  }
  point(J.chest,[0,0,0],.79);
  point(J.rider,[0,1.24,0],.39);
  const neck=point(J.throat,[0,.51,1.41],.47);
  const head=point(J.skull,[0,.644,2.52],.52,neck);
  point(J.skull,MOUTH,.32,head);
  const base=point(J.tail,[0,-.18,TAIL[0]],.49);
  point(J.tail+3,[0,-.04,TAIL[3]],.245,base);
  for(const s of [-1,1]){
    let last=0;
    for(const [i,[x,y,z]] of WING.entries())
      last=point((s<0?J.left:J.right)+i,[x*s,y,z],[.49,.66,.68,.56][i],last);
  }
  return targets;
}
export function dragon(pack,team){
  for(const young of [false,true]){
    const {parts,bones}=dragonModel(team,young);
    const main=parts.map(({key,geometry})=>({
      key:key==='enamel'?'scales':key,geometry
    }));
    const [x,y,z]=MOUTH;
    pack((young?'hatchling':'dragon')+team,{main},{bones,head:J.skull,mouth:{x,y,z:-z},targets:young?[]:targets()});
  }
  const {parts,bones}=eggModel(team);
  pack('egg'+team,{main:parts},{bones});
}
