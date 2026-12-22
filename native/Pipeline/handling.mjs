// Keys are the actions of the shared simulation. Each exchange ends at the
// same carry socket as the loop it hands off to. The woodcutter's loose log
// remains in the clearing until he actually has it in hand.
import {Matrix4,Quaternion,Vector3} from 'three';
const V=(...xyz)=>new Vector3(...xyz);
const clamp=v=>Math.min(1,Math.max(0,v));
function fade(t,a,b){const f=clamp((t-a)/(b-a));return f*f*(3-2*f);}

export const exchanges={
  take:['take','parcel'],putdown:['putdown','parcel'],
  takeTimber:['take','beam'],setTimber:['putdown','beam'],
  takeSack:['take','sack'],setSack:['putdown','sack'],
  pickup:['pickup','beam']
};

// Solve each arm from its palm and elbow pole. The clothing, cuffs and
// fingers already follow the same shoulder and forearm joints.
function arm(shoulder,elbow,goal,side,weight){
  if(weight<.001)return;
  const dir=goal.clone().sub(shoulder.position);
  const d=Math.min(.563,Math.max(.104,dir.length()));
  dir.normalize();
  const upper=.28,fore=.285;
  const near=(d*d+upper*upper-fore*fore)/(2*upper*d);
  const high=Math.sqrt(1-near*near);
  const pole=V(side,-.57,-.53);
  pole.addScaledVector(dir,-dir.dot(pole)).normalize();
  const back=dir.clone().multiplyScalar(-near).addScaledVector(pole,-high);
  const front=dir.clone().multiplyScalar(high).addScaledVector(pole,-near);
  const basis=new Matrix4().makeBasis(back.clone().cross(front),back,front);
  shoulder.quaternion.slerp(new Quaternion().setFromRotationMatrix(basis),weight);
  const hinge=-Math.acos((d*d-upper*upper-fore*fore)/(2*upper*fore));
  elbow.rotation.x+=(hinge-elbow.rotation.x)*weight;
}

export function transfer(v,action,load,u){
  const q=v.j,slot=v.carrySlot,spine=q.spine;
  const long=load==='beam',sack=load==='sack',shoulder=long||sack;
  // The storekeeper relinquishes a load at .40 seconds. The worker lets
  // go at .44 on delivery. A short crouch on either side sells its weight.
  const put=action==='putdown';
  const lift=put?1-fade(u,.053,.544):fade(u,.492,.944);
  const grip=put?1-fade(u,.556,.847):fade(u,.197,.471);
  const strain=Math.sin(Math.PI*lift);
  const crouch=fade(u,.04,.365)*(1-fade(u,.558,.938));
  spine.rotation.x+=.243*crouch-.114*lift;
  spine.rotation.y*=.4;
  q.hips.rotation.y*=.41;
  q.head.rotation.x-=.185*crouch;
  q.head.rotation.z+=shoulder?.167*lift:.071*strain;
  q.head.rotation.y+=.213*strain;
  if(strain>.769)v.open=true;
  v.group.updateMatrixWorld(true);
  // Ground coordinates are in metres relative to the soles. Bring the
  // centre and orientation into spine space before raising the parcel.
  const pivot=shoulder?V(sack?.3:.27,sack?.7:.65,0):V(0,.142,.36);
  const floor=V(shoulder?.232:.077,long?.106:sack?.174:.149,shoulder?.493:.524).multiplyScalar(1/3.5);
  const from=spine.worldToLocal(floor);
  const rotation=spine.getWorldQuaternion(new Quaternion()).invert();
  if(shoulder)rotation.multiply(new Quaternion().setFromAxisAngle(V(0,1,0),long?.752:.437));
  slot.quaternion.copy(rotation).slerp(new Quaternion(),lift);
  const center=from.lerp(pivot,lift);
  center.z+=strain*(shoulder?.174:.087);
  center.x+=strain*(shoulder?.134:.025);
  center.y+=strain*(shoulder?.092:.047);
  slot.position.copy(center).sub(pivot.clone().applyQuaternion(slot.quaternion));
  const hand=(x,y,z)=>V(x,y,z).applyQuaternion(slot.quaternion).add(center);
  const left=shoulder?hand(sack?.084:.119,.016,.205):hand(.206,0,0);
  const right=shoulder?hand(-.104,-.01,-.185):hand(-.206,0,0);
  arm(q.shL,q.elL,left,1,grip);
  arm(q.shR,q.elR,right,-1,grip*(shoulder?1-fade(lift,.43,.92):1));
  if(action==='pickup')q.tool.scale.setScalar(1-.9998*fade(u,.051,.316)*(1-fade(u,.839,.966)));
}
