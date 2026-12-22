import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {Quaternion,Vector3} from 'three';
import {World} from '../../src/world.js';
import {loadText} from '../../src/save.js';
import {J,MOUTH,makePose,poseDragon,socket} from '../../src/dragon-pose.js';
import {CLUTCH,NEST} from '../../src/dragons.js';
const host={};
const read=name=>fs.readFileSync(new URL('../Assets/Resources/Baked/'+name,import.meta.url));
vm.runInNewContext(read('Rules.txt').toString(),host);
const game=host.acre,scenario='level14';
const farm=(f,team=0)=>f.buildings.find(b=>b.kind==='dragonfarm'&&b.team===team);
const rider=f=>f.people.find(p=>p.kind==='dragon'&&!p.team);
function inspect(name){
  const b=read(name+'.bytes');
  const model=JSON.parse(b.subarray(4,b.readUInt32LE(0)+4));
  assert.ok(model.entries.every(e=>e.skin&&e.indices>0));
  return model;
}

test('the two broods share the sculpt, jaw attachment and joint count across clients',()=>{
  for(const team of [0,1]){
    const egg=inspect('egg'+team);assert.equal(egg.bones,2);
    for(const kind of ['dragon','hatchling']){
      const model=inspect(kind+team);
      assert.equal(model.bones,J.count);
      assert.equal(model.head,J.skull);
      assert.deepEqual(model.mouth,{x:MOUTH[0],y:MOUTH[1],z:-MOUTH[2]});
    }
  }
});
test('a native clutch uses the delivered goods, hatches once and takes off after a reload',()=>{
  assert.deepEqual({...game.start(scenario).nest},NEST);
  let frame=game.tick(0);
  const id=farm(frame).id;
  const brood=(on,b=id)=>game.command({op:'dragon',id:b,key:on?'raise':'cancel'});
  assert.equal(brood(true,farm(frame,1).id),false);
  assert.ok(brood(true));assert.ok(brood(false));assert.ok(brood(true));
  frame=game.tick(CLUTCH.hatch-.1);
  assert.equal(farm(frame).anim,'egg');
  assert.equal(farm(frame).shell.turns.length,2);
  assert.equal(brood(false),false);
  game.start(scenario,game.save());
  frame=game.tick(.36);
  assert.equal(farm(frame).anim,'hatchling');
  assert.equal(farm(frame).pose.turns.length,J.count);
  assert.ok(farm(frame).shell.turns[1].x>.1);
  assert.ok(frame.sounds.includes('hatch')||frame.cues?.some(e=>e.name==='hatch'));
  assert.ok(game.interfaceState(id).picked.brood);
  game.tick(CLUTCH.grow-1); // Drain the normal simulation event queue before takeoff.
  frame=game.tick(1);
  assert.equal(farm(frame).anim,'empty');
  assert.equal(game.interfaceState(id).dragonsRaised,1);
  const flight=frame.people.filter(u=>u.kind==='dragon'&&!u.team);
  assert.equal(flight.length,2);
  assert.ok(flight.some(u=>u.takeoff>0&&u.scale<1));
  assert.ok(frame.sounds.includes('roar')||frame.cues?.some(e=>e.name==='roar'));
});
test('attack and recall use the shared simulation and the projected mouth tracks the jaw through a save',()=>{
  game.start(scenario);
  let f=game.tick(0);
  const enemy=farm(f,1),ids=[rider(f).squad];
  assert.ok(game.command({op:'move',id:enemy.id,ids,x:enemy.x,z:enemy.z}));
  for(let i=0;i<180&&!(rider(f)?.fire?.age>=.5);i++)f=game.tick(.1);
  const a=rider(f);
  assert.equal(a.fire.hit,false);
  assert.equal(a.inSight,true);
  assert.equal(a.duel,false);
  assert.equal(a.aimY,a.fire.y);
  assert.ok(Math.abs(a.reach-Math.hypot(a.fire.x-a.x,a.fire.z-a.z))<.001);
  const pose=a.pose,src=new World(11,{scenario});
  const save=game.save();
  assert.ok(loadText(src,save));
  const u=src.units.find(v=>v.id===a.id),p=makePose();
  poseDragon(p,u,src.time);
  const expected=socket(p,J.skull,MOUTH);
  const t=pose.positions[J.skull],q=pose.turns[J.skull];
  const xyz=new Vector3(MOUTH[0],MOUTH[1],-MOUTH[2])
    .applyQuaternion(new Quaternion(q.x,q.y,q.z,q.w).normalize()).add(new Vector3(t.x,t.y,t.z));
  assert.ok(xyz.distanceTo(new Vector3(expected.x,expected.y,-expected.z))<.001);
  assert.equal(a.flyY,u.flyY);
  game.start(scenario,save);
  f=game.tick(.6);assert.equal(rider(f).fire.hit,true);
  const hp=farm(f,1).hp;
  assert.ok(hp<enemy.hp);
  assert.ok(game.command({op:'roost',ids}));
  assert.equal(game.interfaceState().battle.squads.find(s=>s.id===ids[0]).order,'move');
  f=game.tick(2.5);
  assert.equal(farm(f,1).hp,hp);
  assert.ok(rider(f).z>a.z);
});
test('result and gallery animation can play without advancing a battle or changing a save',()=>{
  game.start(scenario);
  let f=game.tick(0);
  const enemy=farm(f,1),ids=[rider(f).squad];
  assert.ok(game.command({op:'move',id:enemy.id,ids,x:enemy.x,z:enemy.z}));
  for(let i=0;i<220&&!rider(f)?.fire;i++)f=game.tick(.1);
  assert.ok(rider(f)?.fire);
  const save=game.save();
  const frames=[0,.088,.75,1.2,2.7,10.2].map(t=>{
    const flight=game.finale(t).people.find(p=>p.id===rider(f).id);
    for(const u of [game.portrait(t),flight]){
      for(const q of u.pose.turns)assert.ok(Math.abs(Math.hypot(q.x,q.y,q.z,q.w)-1)<.002);
    }
    return flight;
  });
  assert.ok(frames[0].fire);
  assert.equal(frames.at(-1).fire,null);
  assert.notDeepEqual(frames[0].pose,frames.at(-1).pose);
  // Only the wall-clock timestamp on the envelope changes.
  const state=s=>{const {at,...payload}=JSON.parse(s);return payload;};
  assert.deepEqual(state(game.save()),state(save));
});
test('riders fly to the click while the foot squads keep their own formation centre',()=>{
  game.start(scenario);
  const world=new World(11,{scenario}),B=world.battle;
  const chosen=B.squads.filter(s=>!s.team), ground=chosen.filter(s=>s.kind!=='dragon');
  const ids=chosen.map(s=>s.id),x=21.4,z=42.1;
  const cx=ground.reduce((n,s)=>n+s.cx,0)/ground.length;
  const cz=ground.reduce((n,s)=>n+s.cz,0)/ground.length;
  const dir=Math.atan2(x-cx,z-cz);
  for(const s of chosen){
    s.stand=null;
    if(s.kind==='dragon')B.move(s,x,z);
    else B.move(s,x+(s.cx-cx),z+(s.cz-cz),dir);
  }
  assert.ok(game.command({op:'move',x,z,ids}));
  assert.equal(game.command({op:'roost',ids}),false);
  for(let i=0;i<10;i++)world.update(.05);
  const result=game.tick(.5);
  for(const s of chosen)for(const u of s.units){
    const p=result.people.find(v=>v.id===u.id);
    assert.ok(Math.hypot(p.x-u.x,p.z-u.z)<.0001,s.kind+' left formation');
  }
  const b=farm(result);
  for(const flying of [false,true]){
    const mark=game.destination(b.x,b.z,flying);
    assert.deepEqual({...mark},B.destFor(b.x,b.z,flying));
    assert.equal(mark.x===b.x&&mark.z===b.z,flying);
  }
});

test('a melee order cannot pin an enemy in the air, a ranged order can',()=>{
  game.start(scenario);
  const start=game.tick(0);
  const enemy=start.people.find(u=>u.kind==='dragon'&&u.team);
  const select=kind=>[start.squads.find(s=>s.kind===kind).id];
  const send=kind=>game.command({op:'move',target:enemy.squad,ids:select(kind),x:enemy.x,z:enemy.z});
  assert.equal(send('swordsman'),false);
  assert.ok(send('crossbowman'));
  const after=game.tick(0);
  assert.equal(after.squads.find(s=>s.kind==='swordsman').target,-1);
  assert.equal(after.squads.find(s=>s.kind==='crossbowman').target,enemy.squad);
});
