// The native client drives the same deterministic world as the browser.
// Nothing in this bundle requires Node, a DOM, a GPU, or a web view.
import {World, BUILD_GROUPS, BUILDINGS, RES_NAMES, SOLDIERS, orderable} from '../../src/world.js';
import {NEST,fireAim} from '../../src/dragons.js';
import {makePose,broodAt,poseDragon,poseEgg,downstroke,chickScale,flightScale,flightY} from '../../src/dragon-pose.js';
import {STATS,ENGINES,canAttack} from '../../src/battle.js';
import {SHIPS,HULLS,isShip,offHull,crew,boards,embark,landAt,purpose,refit,signal} from '../../src/ships.js';
import {pierFor,seaward} from '../../src/sea.js';
import {LEVELS, goalState} from '../../src/level-list.js';
import {saveText, loadText} from '../../src/save.js';

const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
globalThis.btoa ??= s => {
  let r = '';
  for (let i=0;i<s.length;i+=3) {
    const n = s.charCodeAt(i)<<16 | s.charCodeAt(i+1)<<8 | s.charCodeAt(i+2);
    r += digits[n>>18] + digits[n>>12&63] + (i+1<s.length?digits[n>>6&63]:'=') + (i+2<s.length?digits[n&63]:'=');
  }
  return r;
};
globalThis.atob ??= s => {
  let r = '', bits=0, n=0;
  for (const c of s) {
    if (c==='=') break;
    n=n<<6|digits.indexOf(c); bits+=6;
    if (bits>=8) { bits-=8; r+=String.fromCharCode(n>>bits&255); }
  }
  return r;
};
let w, level, menu, message, dirty, lastSeen, finished, was, t0;
const levels = Object.values(LEVELS);
let plots=[];
const seen = o => w.seenAt(Math.floor(o.x),Math.floor(o.z));
const stock = table => Object.entries(table).filter(([,n])=>n>0).map(([k,n])=>n+' '+RES_NAMES[k]).join('   ');
// Climate functions can extend outside [0,1] near a ridge or sea cliff.
// Saturate before byte packing so negative rock cannot turn into sand.
const climateByte = weight => Math.round(255*Math.min(1,Math.max(0,weight)));
const round = n => Math.round(n*10000)/10000;
const pos = o => ({x:round(o.x),z:round(o.z)});
function goal(g) {
  if(g.dragons)return 'Raise a dragon';
  if(g.ships)return 'Launch a '+(HULLS[g.of]?.name||'ship').toLowerCase();
  if(g.landed)return 'Bring home '+RES_NAMES[g.landed].toLowerCase()+' by sea';
  const key = g.build || g.walled || g.fall;
  const name = BUILDINGS[key]?.name || g.name;
  if (key) return (g.walled?'Enclose ':g.fall?'Destroy ':'Build ')+name;
  if (g.make || g.stock) return (g.make?'Produce ':'Store ')+RES_NAMES[g.make||g.stock];
  if (g.due!=null) return 'Deliver '+RES_NAMES[w.rules.dues[g.due].res];
  return g.road?'Pave roads':g.muster?'Muster '+(g.name||'soldiers'):g.waves?'Repel raids':g.engines?'Build siege engines':g.camp!=null?'Clear camp '+(g.camp+1):'Defeat the enemy';
}
function start(scenario,save) {
  interfaceNotes.length=0;
  level=levels.find(l=>l.scenario===scenario);
  w=new World(11,{scenario});
  const extra=save?loadText(w,save):{};
  if (!extra) throw new Error('Incompatible save');
  w.live=true;
  menu=level?.march||scenario==='siege'||scenario==='battle'?[]:w.buildGroups||BUILD_GROUPS;
  was=extra.campaign?.was||[]; t0=extra.campaign?.t0??w.time;
  finished=!!(extra.campaign?.won||w.won);
  w.won=finished; dirty=true; lastSeen=-1; message='';
  const home=level?.cam||w._def?.cam||(scenario==="battle"?{tx:32,tz:33.5,dist:46,yaw:.3,pitch:.67}:null)||{tx:32,tz:34,dist:28,yaw:.28,pitch:.62};
  // Additional, non-interactive landscape on maps with continuous country.
  // Ask the very same height function as the browser for those hills. Leave
  // the playable lattice, the random streams and the pick surface untouched.
  const border=w._def?.apron&&!w.seen?32:0;
  const extent=65+2*border;
  const hills=border?Array.from({length:extent*extent},(_,i)=>{
    const x=i%extent-border,z=Math.floor(i/extent)-border;
    return x>=0&&x<=64&&z>=0&&z<=64?0:round(w.genHeight(x,z));
  }):[];
  return {
    border,hills,nest:NEST,title:level?.name||({town:'Kingsbridge',battle:'Field of Arms',siege:'The Siege'})[scenario],
    // Pick the right costumes before the first shift. A resident indoors
    // is still absent from tick().people until they actually step outside.
    indoors:w.units.filter(u=>u.hidden&&!u.team&&seen(u)).map(({id,kind})=>({id,kind})),
    brief:level?.brief, cam:extra.cam||home, home, menuCam:level?.menuCam,
    climate:Array.from(w.ground,(_,i)=>{
      const x=i%64+.5,z=(i>>6)+.5;
      return climateByte(w.snowAt(x,z))*65536+climateByte(w.dryAt(x,z))*256+climateByte(w.rockyAt(x,z));
    }), heights:Array.from(w.hv), ground:Array.from(w.ground), seams:Array.from(w.oreAt),
    levels:levels.map(({name,scenario,brief})=>({name,scenario,brief})),
    groups:menu.map(([name,keys])=>({name,items:keys.map(key=>{
      const {name,w,h,cost,desc}=BUILDINGS[key];return {key,name,w,h,cost:stock(cost),desc};
    })})), goods:Object.keys(RES_NAMES).filter(k=>k!=="horse"), props:w.props.map(({kind,x,z,rot,afloat})=>({kind,x:x+.5,z:z+.5,rot,afloat}))
  };
}
const treePose=t=>({id:t.id,kind:t.type,x:round(t.x+.5+t.ox),z:round(t.z+.5+t.oz),
  scale:round(t.scale),growth:round(t.growth),rot:round(t.rot)});
function terrain() {
  return {trees:Array.from(w.trees.values(),treePose),
    rubble:w.rubble.filter(seen).map(r=>({x:r.x+.5,z:r.z+.5,active:r.wood})),
    scorch:(w.scorch||[]).filter(seen).map(r=>({x:r.x,z:r.z,scale:r.r})),
    rocks:Array.from(w.rocks.values(),r=>({id:r.id,x:r.x+.5,z:r.z+.5,scale:.65+.35*r.amount/r.max,variant:r.variant,rot:r.rot})),
    fields:Array.from(w.fields.values(),f=>({id:f.id,x:f.x+.5,z:f.z+.5,growth:round(f.growth)})),
    road:Array.from(w.road),seen:w.seen?Array.from(w.seen):[]};
}
function info(b) {
  const d=b.def;
  let status=b.team?'Enemy building':b.state!=='done'?'Construction '+Math.round(100*b.progress)+'%':b.active?'Working':d.worker?(b.staffed?'Staffed':'Waiting for worker'):'Standing';
  if(!b.team&&d.in&&b.staffed&&!b.active&&b.state==='done'){
    const need=d.in.filter(key=>!(b.inp[key]>0));
    status=need.length?'Needs '+need.map(k=>RES_NAMES[k]).join(', '):'Waiting for pick-up';
  }
  const actions=[];
  if (!b.team) {
    if (b.state==='done') {
      for (const k of d.train||[]) {
        actions.push({name:'Train '+k+'  ·  1 gold',op:'train',key:k});
        actions.push({name:'Dismiss '+k,op:'dismiss',key:k});
      }
      if(d.recruit) for(const [k,v] of Object.entries(SOLDIERS)) if(!w.soldierKinds||w.soldierKinds.includes(k)) actions.push({name:v.name+'   '+stock(v.kit),op:'recruit',key:k});
      if(d.engines&&w.battle) {
        if(!b.making) for(const [k,e] of Object.entries(ENGINES))actions.push({name:e.name+'   '+stock(e.cost),op:'engine',key:k});
        else if(!b.work)actions.push({name:'Call it off',op:'engine',key:''});
      }
      if(d.ships&&w.battle) {
        if(!b.making) for(const [k,s] of Object.entries(SHIPS))actions.push({name:s.name+'   '+stock(s.cost),op:'ship',key:k});
        else if(!b.work)actions.push({name:'Call it off',op:'ship',key:''});
      }
      for(const k of orderable(d)) actions.push({name:'Order '+RES_NAMES[k]+'  ('+(b.orders[k]||0)+')',op:'order',key:k});
    }
    if(d.nest&&b.state==='done'&&!b.work)actions.push({name:b.brood?'Call it off':'Raise dragon',op:'dragon',key:b.brood?'cancel':'raise'});
    if (w.canDemolish(b)) actions.push({name:'Demolish',op:'demolish'});
  }
  const extra=[];
  if(b.state!=='done')extra.push(Object.entries(d.cost).map(([k,v])=>(b.delivered[k]||0)+'/'+v+' '+RES_NAMES[k]).join('   '));
  if(d.tower&&d.shoot)extra.push('Range '+Math.floor(d.shoot.range)+' tiles');
  if(d.ring||d.keep)extra.push('Strength '+Math.round(b.hp??w.maxHp(b))+' / '+w.maxHp(b));
  if(d.tax)extra.push((b.walled?'Double dues':'Standard dues')+'   '+(w.taxed||0)+' gold collected');
  if(d.heal)extra.push('Healing radius '+Math.floor(d.heal)+' tiles');
  if(b.type==='farm'&&b.fields)extra.push('Ripe fields '+b.fields.filter(f=>f.stage==='ripe').length+' / '+b.fields.length);
  if(b.type==='inn')extra.push((w.meals||0)+' meals served');
  if(d.ships&&b.making)extra.push('Building a '+SHIPS[b.making].name.toLowerCase()+'   '+Math.round(100*b.work/SHIPS[b.making].time)+'%');
  if(d.engines&&b.making)extra.push('Making '+b.making+'   '+Math.round(100*b.work/ENGINES[b.making].time)+'%');
  if(d.train)extra.push('Available gold '+(w.stock.gold-w.stockRes.gold));
  return {trade:!!d.trade && !b.team && b.state==='done',name:d.name,desc:d.desc,status,actions,contents:[stock(b.inp),stock(b.out),...extra].filter(Boolean).join('   ')};
}
// Each joint transforms a vertex from sculpt space. Mirror across Z once
// here, to match the reflected mesh in models.mjs and the native map.
const rig=makePose(), shell=makePose(2);
function projectPose(p){
  return {
    positions:p.map(({position:v})=>({x:round(v.x),y:round(v.y),z:-round(v.z)})),
    turns:p.map(({quaternion:q})=>({x:-round(q.x),y:-round(q.y),z:round(q.z),w:round(q.w)}))
  };
}
function dragonPose(u,young=false,time=w.time){
  poseDragon(rig,u,time,young);
  return {pose:projectPose(rig)};
}
function flightTarget(u){
  const target=u.fire?.target||u.foe||u.squad?.prey||u.squad?.target?.units[0];
  const aim=u.fire||(target&&fireAim(w,target));
  if(!aim||!Number.isFinite(aim.x)||!Number.isFinite(aim.z)||!seen(aim))return {};
  return {inSight:true,duel:target?.flyY!=null,reach:Math.hypot(aim.x-u.x,aim.z-u.z),aimY:aim.y};
}
function nursery(b){
  const {stage,growth}=broodAt(w,b),young=stage==='hatchling';
  const o={anim:stage,growth,scale:chickScale(growth)};
  if(young)Object.assign(o,dragonPose(b,true));
  if(stage==='egg'||young&&growth<.022){
    const t=young?Math.min(1,growth*244):0;
    poseEgg(shell,young?1:growth,w.time,t*t*(3-2*t));
    o.shell=projectPose(shell);
  }
  return o;
}
// Ships travel apart from the people: where each lies, how she is moving, who
// and what is on her deck, and how far down the slip a new hull has come.
const pile=(table,most=12)=>Object.entries(table||{}).flatMap(([key,n])=>Array(Math.max(0,n)).fill(key)).slice(0,most);
// `reach` and `arc` say where her guns bear, to either side. `course` is the way
// one of ours has still to go: x and z of each turning point, then of the end.
function course(u){
  const s=u.squad,to=s?.order==='move'?s.dest:s?.order==='land'||s?.order==='board'?s.strand:s?.order==='haul'?(s.leg==='home'||s.leg==='unload'?s.yard:s.quay)?.pier?.berth:null;
  if(!to||u.team||u.moored)return [];
  return [...(u.route?.path||[]).filter(p=>Math.hypot(p.x-to.x,p.z-to.z)>.7),to].flatMap(p=>[round(p.x),round(p.z)]);
}
const vessel=u=>({id:u.id,kind:u.kind,team:u.team||0,squad:u.squad?.id??-1,...pos(u),dir:round(u.dir),
  reach:HULLS[u.kind].guns?.range||0,arc:HULLS[u.kind].guns?.arc||0,course:course(u),
  pace:round(u.pace),helm:round(u.helm),health:round(u.hp/u.maxHp),deadT:u.dead?round(Math.max(.001,u.deadT)):0,
  slide:u.slide==null?-1:round(u.slide),moored:!!u.moored,plank:u.moored?u.plank||0:0,name:u.name,order:u.squad?.order||'',
  crew:(u.aboard||[]).flatMap(g=>g.units.map(o=>({id:o.id,kind:o.kind,team:o.team||0}))),goods:pile(u.cargo)});
// What a building by the sea has in the water, what lies on its quay, and the
// hull that is on the stocks.
const jetty=p=>({x0:p.x0,z0:p.z0,x1:p.x1,z1:p.z1,dir:p.dir,slip:!!p.slip,sx:p.slip?.x||0,sz:p.slip?.z||0});
const waterfront=({pier,def,inp,out,making,work,state})=>({
  pier:jetty(pier),
  goods:pile(def.quay?inp:out,10),
  making:state==='done'&&making||'',work:making?round(Math.min(1,work/SHIPS[making].time)):0});
// Where they would go, for the plan that goes about with the pointer.
function berth(key,x,z){
  const d=BUILDINGS[key],p=d?.pier&&pierFor(w,x,z,d.w,d.h,d.pier);
  return p?jetty(p):{};
}
// A battery watches the sea until there is somebody to lay its guns on.
function bearing(b){
  if(b.aim!=null)return round(b.aim);
  const s=seaward(w,b.cx,b.cz);
  return s.x||s.z?round(Math.atan2(s.x,s.z)):0;
}
const souls=()=>w.units.reduce((n,u)=>n+(u.team||u.dead?0:isShip(u.kind)?crew(u):1),0);
function tick(dt,selected) {
  for(let left=dt;left>1e-7;left-=.05) w.update(Math.min(left,.05));
  if (w.events.some(e=>e.type==='razed'||e.type.startsWith('tree')||e.type.startsWith('rock'))||w.groundDirty||w.terrainDirty||lastSeen!==w.seenN) dirty=true;
  if(w.notes.length) message=w.notes.at(-1).text;
  for(const {text,x,z,kind} of w.notes)interfaceNotes.push({text,x,z,kind});
  if(interfaceNotes.length>8)interfaceNotes.splice(0,interfaceNotes.length-8);
  w.notes.length=0;
  const graded=w.terrainDirty; lastSeen=w.seenN; w.groundDirty=w.terrainDirty=false;
  // The plot layout changes rarely, while growth and harvest change on
  // simulation ticks. Keep the small parallel array in the same map order.
  const grain=Array.from(w.fields.values(),(f,i)=>{
    if(f.id!==plots[i])dirty=true;
    return round(f.growth);
  });
  if(grain.length!==plots.length)dirty=true;
  const land=dirty?terrain():undefined;
  if(land)plots=land.fields.map(f=>f.id);
  // Keep coordinates, gain and delayed responses on the native side of
  // the bridge. Unknown territory cannot give away an enemy through audio.
  const sounds=[],cues=[],impacts=[];
  function cue(name,x,z,gain=1,delay=0){
    if(!Number.isFinite(x)||!Number.isFinite(z)){sounds.push(name);return;}
    if(seen({x,z}))cues.push({name,x:round(x),z:round(z),gain,delay});
  }
  for(const e of w.events){
    if(e.type==='sfx'){
      const key=e.name==='voice'?'voice.'+(e.o?.mood||'say')+(e.o?.deep?'.deep':''):e.name;
      cue(key,e.x,e.z,e.o?.gain,e.o?.delay);
    }
    if(e.b&&!e.swap&&(e.type==='built'||e.type==='razed'))
      cue(e.type==='built'?'fanfare':'collapse',e.b.cx,e.b.cz);
    if(e.type==='treeFall'&&e.tree)cue('creakFall',e.tree.x,e.tree.z);
    if(e.type==='lost')sounds.push('crash');
    if(e.b&&['built','razed'].includes(e.type)&&seen(e.b))impacts.push({kind:e.type,id:e.b.id,x:e.b.cx,z:e.b.cz,w:e.b.w,h:e.b.h,team:e.b.team||0,anim:e.b.type,active:!!e.sacked,quiet:!!e.swap});
    if(e.tree&&e.type==='treeFall'&&seen(e.tree))impacts.push({...treePose(e.tree),kind:e.type,anim:e.tree.type,active:!!e.tree.taken,dir:e.tree.fallDir||0});
  }
  w.events.length=0;
  // Arrows meant for a ship come down on her deck and not on the water.
  const afloat=w.units.filter(u=>isShip(u.kind)&&seen(u));
  const shots=(w.battle?.shots||[]).filter(a=>seen({x:a.x0,z:a.z0})||seen({x:a.x1,z:a.z1}))
    .map(({x0,z0,x1,z1,t,dur,arc,kind,h0,h1,team,by,prey,flyY})=>({
      x0,z0,x1,z1,t,dur,arc,kind,h0:h0??.72,h1:h1??(afloat.some(o=>offHull(o,x1,z1)<.2)?.52:.15),flyY,team:team||0,
      from:by?.kind==='catapult'&&seen(by)?by.id:-1,target:prey&&seen(prey)?prey.id:-1
    }));
  if(w.battle){
    for(const e of w.battle.fx){
      if(!Number.isFinite(e.x)||!Number.isFinite(e.z)||!seen(e))continue;
      const heavy=STATS[e.kind]?.def>=3,hull=isShip(e.kind);
      const sound=({cannon:'cannon',crash:'splinter',splash:'plume',sink:'founder',hop:'tread',
        loose:e.kind==='stone'?'winch':e.kind==='bolt'?'bolt':'bow',hit:hull?e.how==='ball'?null:'thunk':heavy?'mail':'strike',block:e.steel?'parry':'buckler',
        smash:e.ram?'ram':'boulder',death:heavy?'mail':'strike',batter:'knock',yell:'skirmish',stuck:e.quiet?null:'tap',breath:'breath'})[e.type];
      if(e.type==='death'&&e.kind!=='dragon'&&!STATS[e.kind]?.engine)
        cue(heavy?'voice.oof.deep':'voice.oof',e.x,e.z,.59,.053);
      if(sound)cue(sound,e.x,e.z,e.type==='stuck'?.43:1);
      if(['hit','block','death','smash','stuck','batter','loose','yell','breath','cannon','crash','splash','sink','hop'].includes(e.type))
        impacts.push({kind:e.type,...pos(e),y:e.y||0,id:e.b?.id??e.ship??-1,team:e.team||0,dir:e.dir||0,
          flyY:e.flyY,active:!!(e.hit||e.on),variant:e.steel?1:0,anim:e.kind||e.by||'',quiet:!!e.quiet});
    }
    w.battle.fx.length=0;
  }
  if(graded&&land)land.heights=Array.from(w.hv);
  dirty=false;
  const b=w.buildings.find(b=>b.id===selected && seen(b));
  // Campaign milestones latch, including those measured by current stock.
  const goals=(level?.goals||w._def?.level?.goals||[]).map((g,i)=>{
    const state=goalState(w,g);
    if(was[i]) {state.done=true;state.busy=false;}
    else if(state.done){was[i]=true;if(w.time-t0>1)sounds.push('bell');}
    return {name:goal(g),key:g.build||(g.road?'road':null),...state};
  });
  if(!w.lost && goals.length && goals.every(g=>g.done)) finished=w.won=true;
  const due=w.rules?.dues?.[w.shipped||0], raid=w.nextRaid();
  const timer=due?RES_NAMES[due.res]+' due':level?.deadline?level.clockName||'Time left':raid!=null&&!w.battle?.alive(1)?'Next raid':'';
  const remaining=timer?Math.max(0,due?due.by-w.clock:level?.deadline?level.deadline-w.clock:raid):-1;
  const stores=(w.resGroups?.flatMap(g=>g[1])||Object.keys(RES_NAMES)).map(key=>({key,name:RES_NAMES[key],count:String(w.stock[key]||0)}));
  // A felled tree no longer occupies a tile, but remains the woodcutter's
  // target through the separate fall, trimming and lifting animations.
  const timber=[];
  for(const u of w.units){
    if(dt>0&&u.flyY!=null&&!u.dead&&!u.hidden&&seen(u)){
      const f=downstroke(u,w.time,dt);
      if(f>.2){
        cue('wing',u.x,u.z,f);
        impacts.push({kind:'wing',id:u.id,...pos(u),progress:f,dir:u.dir,pace:u.pace,
          flyY:u.flyY,takeoff:u.takeoff,scale:flightScale(u)});
      }
    }
    if(u.kind!=='woodcutter'||!u.target||!['fell','toLog','limb','pickup'].includes(u.state))continue;
    const t=u.target;
    if(t.taken||!Number.isFinite(t.logX)||!seen(t))continue;
    timber.push({...treePose(t),dir:round(t.fallDir),ox:t.logX,oz:t.logZ,
      progress:round(t.limb),elapsed:u.state==='fell'?1.75-u.timer:1.75});
  }
  return {sounds,cues,shots,impacts,timber,grain,stores,timer,losses:w.battle?.losses?.[0]||0,kills:w.battle?.losses?.[1]||0,auto:!!w.battle?.ai[0],battleResult:w.battle?.over?.winner??-2,
    squads:(w.battle?.squads||[]).filter(s=>!s.team&&s.units.length).map(s=>({
      id:s.id,kind:s.kind,name:isShip(s.kind)?s.units[0].name:STATS[s.kind].name,cols:s.cols,count:s.units.length,x:s.cx,z:s.cz,
      canHitAir:canAttack(s.kind,'dragon'),canHitShips:canAttack(s.kind,'cog'),canHitLand:canAttack(s.kind,'axeman'),
      target:s.target?.units.some(seen)?s.target.id:-1})),
    time:w.time,clock:w.clock,remaining,land,goals,won:finished,lost:w.lost,message,
    stock:stock(w.stock),population:souls(),info:b?info(b):undefined,
    buildings:w.buildings.filter(seen).map(b=>({id:b.id,kind:b.type,x:b.cx,z:b.cz,y:round(w.footY(b)),w:b.w,h:b.h,team:b.team||0,
      progress:b.state==='done'?1:Math.min(.999,b.progress),active:b.active,hp:(b.hp??w.maxHp(b))/w.maxHp(b),
      ...(b.def.nest?nursery(b):{}),...(b.pier?waterfront(b):{}),...(b.def.battery?{aim:bearing(b),reach:b.def.shoot.range}:{}),
      station:b.team?null:w.stationOf(b),links:b.def.wall?w.wallLinks(b.x,b.z,b.team):0,turned:b.type==='gate'&&w.gateTurned(b)})),
    ships:afloat.map(vessel),
    people:w.units.filter(u=>!u.hidden&&!isShip(u.kind)&&seen(u)).map(u=>({id:u.id,kind:u.kind,...pos(u),ox:u.ox,oz:u.oz,deadT:u.deadT,atk:u.atk,hurt:u.hurt,block:u.block,timed:!!u.squad,release:STATS[u.kind]?.ranged?.at??STATS[u.kind]?.at,dir:round(u.dir),carry:u.carry,bubble:u.bubble,anim:u.dead?'die':u.anim,
      // A load can be resting at a door before it enters the carrier's hands.
      // Keep that picture separate from possession and inventory accounting.
      ...(u.kind==='carrier'&&(u.anim==='take'||u.anim==='putdown')?
        {exchange:u.task?.res||u.carry,elapsed:round(.8-Math.max(0,u.task?.act||0))}:
        u.anim==='pickup'&&u.state==='pickup'?{elapsed:round(1-u.timer)}:{}),
      ...(u.kind==='farmer'&&u.target&&(u.anim==='work'||u.anim==='bind')?
        {plot:u.target.id,elapsed:round((u.anim==='bind'?2.2:3)-u.timer)}:{}),
      ...(u.flyY!=null?{...dragonPose(u),...flightTarget(u),scale:flightScale(u),flyY:flightY(u,w.heightAt(u.x,u.z)),bank:u.bank,pace:u.pace,takeoff:u.takeoff,cool:u.cool,
        fire:u.fire?{x:u.fire.x,y:u.fire.y,z:u.fire.z,age:u.fire.age,hit:!!u.fire.hit}:null}:{}),
      team:u.team||0,squad:u.squad?.id??-1,health:u.maxHp?u.hp/u.maxHp:1}))};
}
function command({op,key,x,z,id,target,other,ids,shift,amount}) {
  const b=w.buildings.find(b=>b.id===id&& !b.team);
  const B=w.battle;
  if(op==='wallCheck')return !!w.ringAt(x,z)?.def.wall;
  if(op==='unwall'){
    const old=w.ringAt(x,z);
    if(!old?.def.wall)return false;
    dirty=true;
    return w.demolish(old);
  }
  if(op==='roadCheck'){
    if(!w.inb(x,z)||!w.seenAt(x,z))return false;
    if(shift)return w.canRemoveRoad(x,z);
    const i=z*64+x;
    return !w.road[i]&&!w.bld[i]&&!w.rockAt[i]&&!w.treeAt[i]&&!w.fieldAt[i]&&!w.propAt[i]&&w.ground[i]<2;
  }
  if(op==='check'||op==='build') {
    if(!menu.some(([,keys])=>keys.includes(key)) || !w.canPlace(key,x,z)) return false;
    if(op==='build') {const added=w.addBuilding(key,x,z);dirty=true;globalThis.acre.last=added.id;}
    return true;
  }
  if(op==='road'||op==='erase') {dirty=true;return op==='road'?w.planRoad(x,z):w.removeRoad(x,z);}
  if(op==='auto'&&B&&['battle','siege'].includes(w.scenario)) {
    B.ai[0]=!B.ai[0];
    if(B.ai[0])B.aiDelay=0;else for(const squad of B.squads)if(!squad.team)B.halt(squad);
    return true;
  }
  if(op==='dismiss')return w.dismiss(key);
  if(B && !B.over && !B.ai[0] && ids?.length) {
    const group=ids.map(i=>B.squads.find(q=>q.id===i&&!q.team&&q.units.length)).filter(Boolean);
    if(!group.length)return false;
    const fleet=group.filter(q=>isShip(q.kind)),men=group.filter(q=>!isShip(q.kind));
    // Would a click there be an order for those chosen: for soldiers to go
    // aboard one of our ships, or for a ship to do something at a building of
    // ours? If not, it picks out the ship or the building.
    if(op==='suits'){
      const ship=B.squads.find(t=>t.id===target&&!t.team&&isShip(t.kind));
      return ship?group.some(q=>boards(q,ship)):!!b&&fleet.some(q=>purpose(q,{b}));
    }
    // As in battle-ui.js, only the marching squads form ranks. Every
    // rider is sent to the actual click and approaches on its own bearing.
    const ground=men.filter(q=>!STATS[q.kind].flying),core=ground.length?ground:group;
    if(op==='roost'&&(group.some(q=>!STATS[q.kind].flying)||!w.buildings.some(o=>o.def.nest&&!o.team&&o.state==='done')))return false;
    const on=op==='move'?B.squads.find(t=>t.id===target&&t.units.length):null,foe=on?.team&&on.units.some(seen)?on:null;
    if(foe&&!group.some(q=>canAttack(q.kind,foe.kind)))return false;
    const place=op==='move'&&!foe?w.buildings.find(o=>o.id===id&&seen(o)):null,fort=place?.team?place:null;
    const cx=core.reduce((n,q)=>n+q.cx,0)/core.length,cz=core.reduce((n,q)=>n+q.cz,0)/core.length;
    const dir=Math.hypot(x-cx,z-cz)>1?Math.atan2(x-cx,z-cz):undefined;
    if(op==='link'){
      let changed=false;
      for(const kind of new Set(group.map(q=>q.kind))){
        const list=group.filter(q=>q.kind===kind);
        const into=list.reduce((a,b)=>a.units.length>=b.units.length?a:b);
        for(const q of list)if(q!==into&&B.link(into,q))changed=true;
      }
      return changed;
    }
    if(op==='move'){
      // Soldiers sent to one of our own ships go aboard her, all together.
      const list=on&&!on.team?group.filter(q=>boards(q,on)):[];
      if(list.length)return embark(B,list,on.units[0]);
      const heard=!!fleet.length&&signal(B,fleet,{foe,b:place,x,z,storm:shift});
      for(const q of men){
        q.stand=null;
        if(foe)B.attack(q,foe,shift||!!STATS[q.kind].mounted);
        else if(fort)B.raze(q,fort);
        else if(STATS[q.kind].flying)B.move(q,x,z);
        else B.move(q,x+(q.cx-cx),z+(q.cz-cz),dir);
      }
      return heard||men.length>0;
    }
    if(op==='refit'||op==='ashore'){
      let heard=false;
      for(const q of fleet)if(op==='refit'?refit(B,q):crew(q.units[0])>0&&landAt(B,q,q.cx,q.cz)){q.stand=null;heard=true;}
      if(!heard)w.note(op==='refit'?'There is no shipyard to make for':fleet.some(q=>crew(q.units[0]))?'There is no beach near by to land on':'There is nobody aboard',cx,cz,'warn');
      return heard;
    }
    for(const q of group) {
      if(['storm','halt','wide','narrow','roost'].includes(op))q.stand=null;
      switch(op) {
        case 'halt':B.halt(q);break;
        case 'roost':if(STATS[q.kind]?.flying)B.roost(q);break;
        case 'storm':{
          const t=q.target?.units.length?q.target:B.nearestSquad(q);
          if(t&&t.units.some(seen))B.attack(q,t,true);
          break;
        }
        case 'split': if(!isShip(q.kind))B.split(q);break;
        case 'narrow': case 'wide': B.setCols(q,q.cols+(op==='wide'?1:-1));break;
        case 'disband':if(w.scenario!=='battle'&&B.canDismiss(q))B.dismiss(q);break;
        default:return false;
      }
    }
    return true;
  }
  if(!b) return false;
  switch(op) {
    case 'dragon':return (key==='raise'||key==='cancel')&&w.raiseDragon(b,key==='raise');
    case 'train': return w.train(b,key);
    case 'recruit': return !!SOLDIERS[key]&&w.recruit(b,key);
    case 'engine': return w.buildEngine(b,key);
    case 'ship': return w.buildShip(b,key);
    case 'trade': return key!=='horse' && other!=='horse' && w.trade(b,key,other);
    case 'order': return w.order(b,key,amount||1);
    case 'demolish': dirty=true;return w.canDemolish(b)&&w.demolish(b);
    default: return false;
  }
}
// Idle and settling poses for the gallery and result board. Copy the few
// fields that change so the saved world and its event queues stay untouched.
function portrait(t,stage=0){
  if(stage===2){
    poseEgg(shell,.9,t,0);
    return {pose:projectPose(shell),scale:1,anim:'egg'};
  }
  return {...dragonPose({id:0},stage===1,t),scale:1,anim:stage?'hatchling':'idle'};
}
function finale(t){
  const fade=Math.max(0,1-t/.78);
  return {people:w.units.filter(u=>u.flyY!=null&&!u.hidden&&seen(u)).map(u=>{
    const fire=u.fire&&u.fire.age+t<2.2?{...u.fire,age:u.fire.age+t}:null;
    const pose={...u,fire,deadT:u.dead?u.deadT+t:0,bank:u.bank*fade,pace:u.pace*fade,hurt:0};
    return {id:u.id,...dragonPose(pose,false,w.time+t),anim:u.dead?'die':fire?'fight':'idle',
      flyY:flightY(pose,w.heightAt(u.x,u.z)),scale:flightScale(u),deadT:pose.deadT,
      fire:fire?{x:fire.x,y:fire.y,z:fire.z,age:fire.age,hit:!!fire.hit}:null};
  })};
}
globalThis.acre={start,tick,command,berth,portrait,finale,missions:levels.map(l=>l.scenario),refresh:()=>{dirty=true;},save:cam=>saveText(w,{cam,campaign:{was,won:finished,t0}})};
// Hover and confirmation should point to where a march can actually end.
globalThis.acre.destination=(x,z,flight)=>w.battle.destFor(x,z,flight);

// A read-only projection for the original interface. No pathfinding, combat,
// inventory or deadline decisions are made by the display process.
function interfaceState(selected) {
  const b=w.buildings.find(o=>o.id===selected&&seen(o)), B=w.battle;
  const picked=b?Object.fromEntries(['id','type','hp','hitT','active','state','team','cutOff','progress','delivered','inp','out','work','brood','staffed','orders','making','walled'].map(k=>[k,b[k]])):null;
  if(b)Object.assign(picked,{store:b===w.store,fields:b.fields?.map(f=>({stage:f.stage})),strength:w.maxHp(b),ordered:w.ordered(b),
    lacks:b.making?w.engineLacks(b):{},demolish:w.canDemolish(b)});
  const snapshot={
    time:w.time,clock:w.clock,stock:w.stock,stockRes:w.stockRes,sought:[...w.sought||[]],
    hasNest:w.buildings.some(b=>!b.team&&b.def.nest&&b.state==='done'),dragonsRaised:w.dragonsRaised||0,
    hasYard:w.buildings.some(b=>!b.team&&b.def.ships&&b.state==='done'),
    buildGroups:menu,resGroups:w.resGroups,seams:!!w.seams,soldierKinds:w.soldierKinds,
    shipped:w.shipped,dues:w.rules?.dues,raid:w.nextRaid(),meals:w.meals,taxed:w.taxed,lost:w.lost,
    burnt:w.scorch?.length||0,units:w.units.filter(u=>!u.team&&!u.dead).flatMap(u=>isShip(u.kind)?(u.aboard||[]).flatMap(g=>g.units.map(()=>({kind:g.kind}))):[{kind:u.kind}]),
    canTrain:['builder','carrier'].filter(k=>w.canDismiss(k)),
    recruits:b?.def.recruit?Object.keys(SOLDIERS).filter(k=>w.canRecruit(k)):[],
    horses:b?.def.recruit?w.horses():0,picked,
    sandbox:w._def?.level,
    goals:(level?.goals||w._def?.level?.goals||[]).map((g,i)=>({...goalState(w,g),done:!!was[i]})),
    campaign:{was,won:finished,t0},
    battle:B?{losses:B.losses,over:B.over,ai:B.ai,alive:[B.alive(0),B.alive(1)],
      camps:B.camps.map(({kind,name})=>({kind,name})),waves:B.waves.map(v=>({id:v.id,left:B.waveLeft(v.id)})),
      enemies:B.squads.filter(s=>s.team&&s.units.some(seen)).map(s=>({id:s.id,kind:s.kind,team:s.team,count:s.units.length,name:s.units[0].name})),
      squads:B.squads.filter(s=>!s.team&&s.units.length).map(s=>({id:s.id,team:s.team,kind:s.kind,order:s.order,cols:s.cols,
        canDismiss:B.canDismiss(s),units:s.units.map(u=>({hp:u.hp,cool:u.cool,fire:!!u.fire,...(isShip(u.kind)?
          {kind:u.kind,name:u.name,maxHp:u.maxHp,moored:!!u.moored,cargo:u.cargo,aboard:(u.aboard||[]).map(g=>({kind:g.kind,units:{length:g.units.length}}))}:{})})),
        ...(isShip(s.kind)?{leg:s.leg,raze:s.order==='raze'}:s.order==='board'?{ship:s.ship?.name}:{})}))}:null,
    notes:interfaceNotes.splice(0)
  };
  return snapshot;
}
const interfaceNotes=[];
globalThis.acre.interfaceState=interfaceState;
