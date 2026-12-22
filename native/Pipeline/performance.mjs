// Animation baking, in local metres. Sample complete steps and work cycles,
// retaining the browser rig's foot placement and two-handed tool IK. Fight
// clips use normalised attack time. The native renderer drives them from atk.
import {Quaternion,Vector3} from 'three';
import {VILLAGER_KINDS,animateVillager} from '../../src/people.js';
import {STATS} from '../../src/battle.js';
import {tau} from './sewing.mjs';
import {exchanges,transfer} from './handling.mjs';
const fps=24,dt=1/fps,scale=1.8;
const sat=x=>Math.max(0,Math.min(1,x));
const ease=x=>sat(x)**2*(3-2*sat(x));
const fract=x=>x-Math.floor(x);
const bump=(x,a,b,c)=>ease((x-a)/(b-a))*ease((c-x)/(c-b));
const travel=new Set(['walk','run','charge','haul','lift','sack','tote','greet']);
const once=new Set(['die','pickup','bind','take','putdown','parry','flinch','greet','flourish','cast','wave']);
const alert=new Set(['fight','cut','charge','flinch','parry']);
const slash=new Set(['knight','scout','militia','swordsman','axeman']);
const speedOf={walk:1.215,run:1.8,charge:2.19,haul:1.18,sack:1.18,tote:1.18,lift:1.145,greet:1.21};
const carryOf={haul:'log',lift:'stone',sack:'grain',tote:'bread',restLog:'log',restLoad:'stone',restSack:'grain'};
const seconds={dejected:3.75,idle:6,die:1.5,cheer:1.167,wave:1.5,greet:1.5,flourish:1.72,parry:.45,flinch:.5,
  pickup:1,bind:2.2,take:.8,putdown:.8,cast:1.33,restLog:3,restLoad:3,restSack:3};
const phaseRates={idle:1.5,wave:1.5,restLog:1.5,restLoad:1.5,restSack:1.5,cheer:5.6,
  pave:4.6,dig:3.3,sow:3.1,scatter:3.1,plant:4.6,fish:1.2,pick:3,serve:2.2,
  forge:4.3,saw:7.2,cleave:6.2,knead:5.4,scrape:3.6,stoke:2.3,scoop:2.7};
const jobs={mason:4.3,miner:5,woodcutter:5,farmer:3.6,sawyer:6.4,carpenter:6.4,baker:6.4,smelter:6.4,tanner:6.4};
const fidgets=['scratch','stretch','hips','rock','tap','look','wave','yawn'];
const drill=['roll','glance','stamp','rap'];

function describe(v,name){
  const horse=!!v.horse,moving=travel.has(name),kind=v.kind;
  const carry=carryOf[name]||null,onceOnly=once.has(name)||!!exchanges[name];
  const action=exchanges[name]?.[0]|| (name==='flourish'?'cheer':name==='cast'?'fish':name==='cut'?'fight':
    moving&&!['run','charge'].includes(name)?'walk':
    ['flinch','parry','wave','dejected','restLog','restLoad','restSack'].includes(name)?'idle':name);
  const speed=horse&&moving?(name==='charge'?3.84:2.198):speedOf[name]||0;
  const mps=speed*3.5/scale;
  const run=ease(mps-1.3)*(carry==='stone'?.5:1);
  const st=.6-run*.19,L=Math.max(.24,Math.min(.36,.2+mps*.1))*(carry?.9:1);
  const freq=Math.max(.7,Math.min(1.75,(st*.5*mps)/L));
  const gal=horse&&name==='charge'?1:0;
  const hoof=Math.max(.7,Math.min(2.1,mps/2))*(1-gal*.14);
  const fight=action==='fight';
  const omega=moving?horse?1.5:tau*freq:
    fight?slash.has(kind)?5.2:STATS[kind]?.ranged?2.6:4.4:
    action==='work'?jobs[kind]||4.2:phaseRates[action]||0;
  const duration=seconds[name]||seconds[exchanges[name]?.[0]]||(moving?1/(horse?hoof:freq):fight?(STATS[kind]?.ranged?.period||STATS[kind]?.period||1.43):tau/omega);
  const frames=Math.max(12,Math.round(fps*duration));
  const length=moving?(horse?mps/hoof:mps/freq)*scale/3.5:0;
  if(!Number.isFinite(frames))throw Error('Animation duration missing for '+name);
  return {kind,name,action,moving,carry,horse,speed,fight,omega,gal,hoof,frames,once:onceOnly,length};
}
function setup(v,desc,variant,neutral){
  const {name,kind,horse,moving,gal,action}=desc;
  const index=VILLAGER_KINDS.indexOf(kind);
  const seed=fract(.338+variant*.659+index*.3723);
  Object.assign(v,{seed,amp:.92+.184*seed,bias:.12,fidgetIn:1e3,clock:0,cut:0,flinch:0,parry:0,blink:1e3,
    open:false,shut:false,sync:null,greet:null,fidget:null,phase:0,lastU:undefined,struck:0,shieldA:0,wind:2*seed,
    lastAnim:null,hatS:{x:0,vx:0,z:0,vz:0},capeS:{x:0,v:0},pose:{...neutral}});
  v.hat.position.set(0,.2,0);
  v.hat.rotation.set(0,0,0);
  v.frame.position.set(0,0,0);
  v.frame.rotation.set(0,0,0);
  v.carrySlot.position.set(0,0,0);
  v.carrySlot.quaternion.identity();
  v.j.tool.scale.setScalar(1);
  v.j.head.position.set(0,.6,0);
  if(horse){
    const h=v.horse;
    Object.assign(h,{go:moving?1:0,gal,ph:0,paw:50,clock:0});
    h.body.rotation.set(0,0,0);h.body.position.set(0,1.12,0);
    h.neck.rotation.set(0,0,0);h.head.rotation.set(0,0,0);
    for(const l of h.legs){l.up.rotation.set(0,0,0);l.lo.rotation.set(0,0,0);}
  }
  const type=(STATS[kind]||kind==='guard')?drill[(variant+index)%(v.shield?4:3)]:fidgets[(index+variant*3)%8];
  return {seed,index,type,sign:(index+variant)%2?1:-1};
}
function aimStroke(v,kind,u,st){
  // The hand traces the authored arc until the blade comes round. Aim
  // shoulder and hips together so the edge crosses the lane in front of the
  // unit at contact. Do this in joint space for every build of the figure.
  const w=bump(u,st-.155,st,st+.164);
  if(!w)return;
  const sword=kind==='swordsman'||kind==='knight';
  const j=v.j,reach=STATS[kind].mounted?.956:.745;
  j.spine.rotation.y+=.462*w;
  j.head.rotation.y-=.299*w;
  const tip=j.tool.localToWorld(new Vector3(0,sword?.929:.529,sword?.03:.27));
  const goal=new Vector3(.022,.31,reach/scale);
  const center=j.shR.getWorldPosition(new Vector3());
  const a=tip.sub(center).normalize(),b=goal.sub(center).normalize();
  const world=j.spine.getWorldQuaternion(new Quaternion());
  const spin=new Quaternion().setFromUnitVectors(a,b);
  const local=world.clone().invert().multiply(spin).multiply(world);
  j.shR.quaternion.premultiply(new Quaternion().slerp(local,w));
}
function sample(v,desc,style,u,frame,mats){
  const {seed,sign,type}=style,{fight,moving,action,horse,name,once,frames,omega,gal,hoof,carry,kind,speed}=desc;
  const time=Math.max(0,frame)*dt,loop=fract(u),phase=loop*tau;
  const first=name==='die'||name==='flinch'||name==='parry';
  const warm=first&&frame<0;
  // Keep breathing, gaze, and tack on the same loop. Offsets depend on the
  // model variant, never the order in which the asset library was built.
  const T=seed*13+Math.sin(phase+seed*2)*(action==='idle'?1.684:.46);
  v.clock=T-dt;v.wind=T+.36;
  v.actT=name==='fish'?2+loop*frames*dt:Math.max(-dt,(frame-1)*dt);
  // A hurrah finishes with both arms back down before the next intake
  // of breath. Let the spring finish settling ahead of the loop seam.
  v.phase=action==='cheer'&&loop>.868?Math.min(1.00001,.868+(loop-.868)*2.9)*tau-omega*dt:phase-omega*dt;
  if(fight){
    const lag=STATS[kind]?.ranged?.028:kind==='pikeman'||kind==='spearman'?.059:.036;
    v.sync=loop+lag-omega*dt/tau;
    // Different gestures share one contact frame, including the backhand.
    v.cut=((name==='cut'?1:0)-Math.floor(seed*3)+3)%3;
    v.lastU=undefined;
  }
  if(name==='idle'&&!horse){
    const j=loop*frames*dt-1.18-seed*.95;
    if(j>=0&&j<dt)v.fidget={type,t:0};
  }
  v.greet=name==='greet'||name==='wave'?{t:time,side:sign}:null;
  v.flinch=name==='flinch'&&!warm?bump(u,-.072,.18,.96):0;
  v.parry=name==='parry'&&!warm?bump(u,-.12,.19,.97):0;
  if(horse){
    const h=v.horse;
    h.clock=T-dt;h.ph=phase-tau*dt*(moving?hoof:fight||action==='cheer'?1.15:0);
    h.paw=name==='idle'?2.12-loop*frames*dt+dt:50;
  }
  v.group.scale.setScalar(scale);
  animateVillager(v,warm?'idle':action,carry,dt,speed,mats);
  v.group.scale.setScalar(1);
  if(frame<0)return;
  const q=v.j;
  if(exchanges[name])transfer(v,action,exchanges[name][1],u);
  const wink=loop-(.23+.45*seed);
  v.lids.visible=v.shut||name==='die'&&u>.28||name==='flinch'&&u<.33||
     (name==='idle'||name==='serve'||name==='fish'||name.startsWith('rest'))&&Math.abs(wink)*frames<1.53;
  if(name==='idle'||name==='wave'){
    const b=bump(u,.17,.247,.43);
    q.spine.rotation.z+=sign*.052*Math.sin(phase);
    q.head.rotation.y+=sign*.28*b;
    q.head.rotation.x-=.067+.081*b;
    q.head.rotation.z+=sign*.074*b;
    q.shR.rotation.z-=.042*(1-Math.cos(phase*2));
    if(name==='wave')v.open=u>.16&&u<.61;
  }
  if(moving&&!horse){
    // A long, jaunty passing pose. Exaggerate the free leg and the shoulder
    // counter-rotation without pulling a supporting foot off its mark.
    const swing=Math.sin(phase),push=Math.cos(phase*2-.66),light=carry?.54:1;
    q.hips.rotation.y-=.057*Math.cos(phase)*light;
    q.spine.rotation.z-=.064*swing*light;
    q.spine.rotation.y+=.087*Math.cos(phase)*light;
    q.head.rotation.x+=.044*push-.032;
    q.head.rotation.z+=swing*.043;
    if(!carry&&name!=='greet'&&name!=='charge'){
      q.shL.rotation.z+=.041+.043*swing;
      q.shR.rotation.z-=.041-.043*swing;
    }
    for(const side of ['L','R']){
      const air=bump(fract(loop+(side==='L'?0:.5)),.46,.758,1.018);
      q['kn'+side].rotation.x+=air*.225*light;
      q['hip'+side].rotation.x-=air*.174*light;
      q['an'+side].rotation.x+=air*.184;
    }
    if(name==='charge'){
      q.spine.rotation.x+=.069;
      v.frame.position.y+=.017*Math.max(0,-push);
    }
  }
  if(name==='dejected'){
    const sigh=.5-.5*Math.cos(phase);
    q.head.rotation.x+=.359+.117*sigh;
    q.head.rotation.z+=sign*.132;
    q.spine.rotation.x+=.112+.09*sigh;
    q.shL.rotation.z-=.094*sigh;
    q.shR.rotation.z+=.11*sigh;
    q.shR.rotation.x-=.176*sigh;
    if(horse){
      v.horse.head.rotation.x+=.173+.089*sigh;
      v.horse.neck.rotation.x+=.148*sigh;
    }
  }
  if(action==='cheer'){
    const air=bump(u,.245,.493,.751),up=bump(u,.07,.368,.933),recoil=bump(u,.691,.807,1);
    q.spine.rotation.y+=sign*.221*up+.107*Math.sin(phase*2);
    q.head.rotation.z+=sign*.146*up;
    if(!horse){
      v.frame.position.y+=.056*air-.012*recoil;
      v.frame.rotation.z-=sign*.117*air;
      q.knL.rotation.x+=air*.451;
      q.hipR.rotation.z-=air*.246;
      q.shL.rotation.z+=.19*up;
      q.shR.rotation.z-=.223*up;
      // Lighter headgear lifts on the way down, then rebounds against the hair.
      if(!STATS[kind]&&kind!=='guard'){
        const toss=bump(u,.359,.578,.761);
        v.hat.position.y+=toss*(name==='flourish'?.24:.118);
        v.hat.rotation.z+=sign*(.281*toss-.139*recoil);
      }
    }
  }
  if(fight){
    const reach=slash.has(kind)?.68:STATS[kind]?.ranged?.at??.63;
    const wind=bump(u,.17,reach-.155,reach),swing=bump(u,reach-.122,reach+.016,reach+.235);
    const finish=bump(u,reach-.032,reach+.093,1);
    const fierce=!STATS[kind]?.ranged;
    if(fierce){
      const arc=name==='cut'?1:.47;
      q.spine.rotation.y+=arc*(.196*wind-.32*finish);
      q.spine.rotation.x+=.119*finish-.074*wind;
      q.head.rotation.y+=arc*(.201*finish-.182*wind);
      q.head.rotation.z-=.079*wind;
      q.hips.position.z+=(horse?.038:.107)*swing;
      if(slash.has(kind)){
        q.shR.rotation.x-=.199*wind;
        q.shR.rotation.z-=.129*swing;
        q.tool.rotation.x+=.153*finish;
        aimStroke(v,kind,u,reach);
      }
      v.open=wind>.718||swing>.116;
      v.shout.visible=v.open;
    }else{
      q.spine.rotation.x-=.083*swing;
      q.head.rotation.x+=.045*finish;
    }
  }
  if(name==='die'){
    // Roll away from the hit. The fall ends in a single, damped bounce.
    const e=bump(time,.03,.22,.54),r=ease((time-.226)/.567);
    v.frame.position.y=.036*e+Math.abs(Math.sin((time-.79)*14))*.034*ease(1-(time-.775)/.41)*r;
    v.frame.position.z=-e*.035;
    q.head.rotation.y+=sign*(.148*e+.26*r);
    if(horse)v.frame.position.y+=.083*r;
  }
  if(horse&&name!=='die'){
    const h=v.horse,prance=action==='cheer'?bump(u,.102,.437,.828):fight?bump(u,.221,.458,.733):0;
    h.tail.rotation.z+=Math.sin(phase-.51)*(moving?.29:.157);
    h.head.rotation.x+=.038*Math.cos(phase*2)-.152*prance;
    h.neck.rotation.x+=.076*Math.sin(phase*2+.58)+.043*prance;
    if(prance){
      // Rotate about the planted hind feet. Carry the saddle and the rider
      // upward together. The forelegs tuck asymmetrically into the crest.
      const theta=prance*(fight?.227:.494),rise=.52*Math.sin(theta);
      const push=.49*(1-Math.cos(theta));
      h.body.rotation.x-=theta;
      h.body.position.y+=rise;
      h.body.position.z-=push;
      v.root.position.y+=rise/3.5;
      v.root.position.z=-push/3.5;
      q.spine.rotation.x+=.138*prance;
      for(const [j,leg] of h.legs.entries()){
        if(j%2){
          leg.up.rotation.x-=prance*(j===1?.421:.292);
          leg.lo.rotation.x+=prance*(j===1?.857:.733);
        }else leg.up.rotation.x+=theta;
      }
    }
  }else if(!moving&&!alert.has(name)&&!once&&action!=='idle'&&action!=='cheer'){
    // Follow through after a tool strike. Keep the arms and the tool on their
    // authored IK path. Their shared parent supplies the extra body weight.
    const at=action==='work'&&['miner','mason','woodcutter'].includes(kind)?.68:.808;
    const effort=bump(u,at-.12,at+.035,at+.19),ready=bump(u,at-.43,at-.199,at);
    if(['work','cleave','forge','pave','dig'].includes(action)){
      q.spine.rotation.x+=.086*effort-.091*ready;
      q.spine.rotation.z+=sign*(.07*effort-.053*ready);
      q.head.rotation.x+=.093*effort;
      q.hips.position.y+=.033*ready-.025*effort;
      if(effort>.69)v.open=true;
    }
    if(action==='serve'||action==='scatter'||action==='sow'){
      q.head.rotation.y+=.28*Math.cos(phase);
      q.spine.rotation.z+=.081*Math.sin(phase);
    }
  }
}

function put(bones,v,values,k,p,q,s){
  v.group.updateMatrixWorld(true);
  for(const b of bones){
    const parent=b.parent;
    const hidden=Math.abs(b.matrixWorld.determinant())<1e-12;
    if(hidden){
      // Even a stowed tool keeps a sensible pivot. An interpolated scale
      // should reveal the tool in the hand, never fly it up from the feet.
      p.setFromMatrixPosition(b.matrixWorld);
      parent.getWorldQuaternion(q);
      s.setScalar(0);
    }else b.matrixWorld.decompose(p,q,s);
    q.normalize();
    const bulk=parent===v.j.spine?1.115:[v.j.shL,v.j.shR,v.j.elL,v.j.elR].includes(parent)?1.16:1;
    values.set([p.x,p.y+(parent===v.hat?.005:0),-p.z,-q.x,-q.y,q.z,q.w,s.x*bulk,s.y,s.z*bulk],k);
    k+=10;
  }
}
// Remove the small residual drift from the secondary springs at a loop seam.
// Joint rotations use the short arc, including clips crossing +/-180 degrees.
function seal(values,bones,frames){
  const step=bones.length*10,tail=Math.max(2,Math.min(9,Math.floor(frames*.166)));
  const delta=new Quaternion(),a=new Quaternion(),b=new Quaternion();
  for(let i=0;i<step;i+=10){
    const end=i+frames*step;
    delta.fromArray(values,i+3).multiply(a.fromArray(values,end+3).invert());
    for(let j=frames-tail;j<frames;j++){
      const u=ease((j-frames+tail)/tail),k=j*step+i;
      for(const h of [0,1,2,7,8,9])values[k+h]+=(values[i+h]-values[end+h])*u;
      a.identity().slerp(delta,u).multiply(b.fromArray(values,k+3)).normalize().toArray(values,k+3);
    }
  }
}

export function record(v,rig,variant,actions,mats){
  const {bones,express}=rig;
  const clips=[],motion=[],neutral={...v.pose};
  const p=new Vector3(),q=new Quaternion(),s=new Vector3();
  const per=bones.length*10;
  for(const name of new Set(actions)){
    const desc=describe(v,name);
    const {frames,once,length}=desc;
    const values=new Float32Array((frames+(once?0:1))*per);
    const style=setup(v,desc,variant,neutral);
    const marks=[];
    for(let frame=once?-12:-Math.min(frames,36);frame<(once?frames:frames+1);frame++){
      // Begin each sample at the default pivots. Applied joint IK and the
      // springs run normally. Only the embellishments below are reset.
      v.root.position.z=0;
      v.hat.position.y=.2;
      v.frame.position.set(0,0,0);
      v.struck=0;
      const u=once?sat(frame/(frames-1)):frame/frames;
      sample(v,desc,style,u,frame,mats);
      if(frame<0)continue;
      if(v.struck&&frame<frames)marks.push(frame);
      express(name,u);
      put(bones,v,values,frame*per,p,q,s);
    }
    if(!once)seal(values,bones,frames);
    if(values.some(n=>!Number.isFinite(n)))throw Error(v.kind+' '+name+' contains an invalid pose');
    clips.push({name,frames,once,length,marks});
    motion.push(Buffer.from(values.buffer,0,frames*per*4));
  }
  const joint=(parent)=>bones.findIndex(b=>b.parent===parent);
  return {motion,meta:{bones:bones.length,clips,grip:joint(v.j.tool),head:joint(v.j.head),
    forearm:joint(v.j.elL),chest:joint(v.j.spine)}};
}
export function repertoire(kind,military,special){
  const names=['idle','walk','cheer','flourish','dejected'];
  if(military){
    names.push('fight','charge','die','flinch','parry');
    if(slash.has(kind)&&kind!=='knight'&&kind!=='scout')names.push('cut');
  }else{
    names.push('run','work','wave','greet','haul','lift','pickup','sack','tote','restSack','restLoad','restLog',...special);
    if(kind==='carrier')names.push('takeTimber','setTimber','takeSack','setSack');
    if(kind==='fisher')names.push('cast');
  }
  return names;
}
