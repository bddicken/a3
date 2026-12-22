import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {World} from '../../src/world.js';
import {LEVELS,goalState} from '../../src/level-list.js';
import {isShip} from '../../src/ships.js';
const missions=Object.values(LEVELS).map(l=>l.scenario);
const host={};
vm.runInNewContext(fs.readFileSync(new URL('../Assets/Resources/Baked/Rules.txt',import.meta.url),'utf8'),host);
const game=host.acre;
for(const scenario of ['town','siege','battle',...missions]) {
  test(scenario+' loads and resumes without changing the rules',()=>{
    const setup=game.start(scenario);
    const reference=new World(11,{scenario});
    assert.deepEqual([...setup.heights],[...reference.hv]);
    const waiting=reference.units.filter(u=>u.hidden&&!u.team&&reference.seenAt(Math.floor(u.x),Math.floor(u.z)));
    assert.deepEqual(Array.from(setup.indoors,u=>[u.id,u.kind]),waiting.map(u=>[u.id,u.kind]));
    let frame;
    for(let n=0;n<20;n++) {frame=game.tick(.05);reference.update(.05);}
    const inSight=reference.units.filter(u=>!u.hidden && reference.seenAt(Math.floor(u.x),Math.floor(u.z)));
    const visible=inSight.filter(u=>!isShip(u.kind)),ships=inSight.filter(u=>isShip(u.kind));
    assert.equal(frame.people.length,visible.length);
    assert.deepEqual(Array.from(frame.ships,s=>s.name),ships.map(u=>u.name));
    frame.ships.forEach((s,i)=>assert.ok(Math.abs(s.x-ships[i].x)<.0001&&Math.abs(s.z-ships[i].z)<.0001&&Math.abs(s.dir-ships[i].dir)<.0001));
    frame.people.forEach((u,i)=>assert.ok(Math.abs(u.x-visible[i].x)<.0001&&Math.abs(u.z-visible[i].z)<.0001));
    const save=game.save();
    game.start(scenario,save);
    const loaded=game.tick(0);
    assert.equal(loaded.stock,frame.stock);
    assert.equal(loaded.clock,frame.clock);
    assert.deepEqual(loaded.buildings,frame.buildings);
    assert.deepEqual(loaded.ships,frame.ships);
  });
}
test('First Hearth construction, road and save',()=>{
  game.start('level1');
  assert.equal(game.command({op:'build',key:'keep',x:31,z:30}),false);
  const start=game.tick(0);
  const place=op=>{
    for(let z=32;z<44;z++)for(let x=27;x<42;x++)if(game.command({op,x,z,key:'woodcutter'}))return true;
  };
  assert.ok(place('build'));assert.ok(place('road'));
  const site=game.tick(.05);
  assert.equal(site.buildings.length,start.buildings.length+1);
  assert.ok(site.land.road.includes(1));
  for(let i=0;i<60;i++)game.tick(2);
  assert.equal(game.tick(0).goals[0].done,true);
});

test('market, school, reservations and delivery outcomes match direct World calls',()=>{
  game.start('town');
  const reference=new World(11,{scenario:'town'});
  const market=reference.buildings.find(b=>b.type==='market'),school=reference.buildings.find(b=>b.type==='school');
  for(const [key,other] of [['plank','stone'],['fish','gold'],['stone','stone']]){
    assert.equal(game.command({op:'trade',id:market.id,key,other}),reference.trade(market,key,other));
  }
  for(const key of ['builder','carrier'])assert.equal(game.command({op:'train',id:school.id,key}),reference.train(school,key));
  for(let i=0;i<250;i++)reference.update(.05);
  const state=game.tick(12.5);
  const label=Object.entries(reference.stock).filter(([,n])=>n>0).map(([k,n])=>n+' '+names[k]).join('   ');
  assert.equal(state.stock,label);
  assert.equal(state.population,reference.units.length);
  assert.deepEqual(Array.from(state.people,u=>u.id),reference.units.filter(u=>!u.hidden).map(u=>u.id));
});
import {RES_NAMES as names} from '../../src/world.js';

test('change ranks, split, link, move, attack and resolve combat against the same battle',()=>{
  game.start('battle');
  const reference=new World(11,{scenario:'battle'}),B=reference.battle;
  const a=B.squads[0],b=B.squads[9];
  B.setCols(a,a.cols-1);
  assert.ok(game.command({op:'narrow',ids:[a.id]}));
  const detached=B.split(a);
  assert.ok(game.command({op:'split',ids:[a.id]}));
  assert.ok(game.tick(0).people.some(u=>u.squad===detached.id));
  B.link(a,detached);
  assert.ok(game.command({op:'link',ids:[a.id,detached.id]}));
  B.move(a,35,35,Math.atan2(35-a.cx,35-a.cz));
  assert.ok(game.command({op:'move',ids:[a.id],x:35,z:35}));
  function compare(seconds) {
    for(let i=0;i<seconds*20;i++)reference.update(.05);
    const state=game.tick(seconds);
    assert.equal(state.people.length,reference.units.length);
    for(const unit of state.people) {
      const u=reference.units.find(u=>u.id===unit.id);
      assert.ok(Math.hypot(u.x-unit.x,u.z-unit.z)<.0001,'position '+u.id);
      assert.equal(unit.health,u.hp/u.maxHp);
      assert.equal(unit.squad,u.squad?.id??-1);
    }
  }
  compare(1);
  B.attack(a,b,false);
  assert.ok(game.command({op:'move',ids:[a.id],target:b.id,x:b.cx,z:b.cz}));
  compare(25);
  assert.ok(B.losses[0]+B.losses[1]>0);
});

test('demolishing the first completed lodge does not cancel its campaign milestone',()=>{
  game.start('level1');
  let id;
  for(let z=32;!id&&z<44;z++)for(let x=27;x<42;x++) {
    if(game.command({op:'build',key:'woodcutter',x,z})){id=game.last;break;}
  }
  assert.ok(id);
  assert.ok(game.tick(120).goals[0].done);
  assert.ok(game.command({op:'demolish',id}));
  assert.ok(game.tick(0).goals[0].done);
  const cam={tx:23,tz:26,dist:14,pitch:.5,yaw:.28};
  const save=game.save(cam);
  assert.deepEqual({...game.start('level1',save).cam},cam);
  const state=game.tick(0);
  assert.ok(state.goals[0].done);
  assert.ok(!state.buildings.some(b=>b.id===id));
  game.start('level1');
  assert.equal(game.tick(0).goals[0].done,false);
});
test('the tithe countdown and available recruits follow the level',()=>{
  game.start('level7');
  const world=new World(11,{scenario:'level7'});
  const frame=game.tick(1);
  assert.equal(frame.remaining,world.rules.dues[0].by-1);
  game.start('level3');
  const barracks=game.tick(0).buildings.find(b=>b.kind==='barracks'&&!b.team);
  assert.ok(barracks);assert.deepEqual(Array.from(game.tick(0,barracks.id).info.actions.filter(a=>a.op==='recruit'),a=>a.key).sort(),new World(11,{scenario:'level3'}).soldierKinds.sort());
});

import {place,roads} from '../../tools/economy-sim.mjs';
import {loadText,saveText} from '../../src/save.js';

test('The First Hearth from an empty build queue through victory and continuing',()=>{
  let w=new World(11,{scenario:'level1'});
  const setup=game.start('level1');
  const orders=[[2,'woodcutter'],[3,'quarry'],[4,'sawmill'],[5,'roads'],[20,'farm'],[25,'inn'],[60,'mill'],[62,'bakery'],[65,'roads'],[120,'woodcutter'],[125,'farm']];
  const milestones=LEVELS[1].goals.map(()=>false);
  let frame;
  for(let time=0;time<1200;time++){
    if(orders[0]?.[0]===time){
      const [,key]=orders.shift();
      if(key==='roads'){
        // Preserve the player's stroke order, including rejected tiles.
        const plan=w.planRoad.bind(w);
        w.planRoad=(x,z)=>{
          const accepted=plan(x,z);
          assert.equal(game.command({op:'road',x,z}),accepted);
          return accepted;
        };
        roads(w,12);
        delete w.planRoad;
      }else{
        assert.ok(setup.groups.some(g=>g.items.some(i=>i.key===key)),key);
        const b=place(w,key);
        assert.ok(b&&game.command({op:'build',key,x:b.x,z:b.z}),key);
      }
    }
    for(let j=0;j<20;j++){w.update(.05);frame=game.tick(.05);}
    for(const b of w.buildings)w.stationOf(b);
    LEVELS[1].goals.forEach((g,i)=>milestones[i]||=goalState(w,g).done);
    assert.deepEqual(Array.from(frame.goals,g=>g.done),milestones,'milestones at second '+(time+1));
    assert.equal(frame.won,milestones.every(Boolean));
    if(time===150){
      game.start('level1',game.save());
      const saved=saveText(w);
      w=new World(11,{scenario:'level1'});
      assert.ok(loadText(w,saved));
    }
    if(frame.won)break;
  }
  assert.ok(frame.won,'the village should produce enough bread');
  const save=game.save();
  const restored=new World(11,{scenario:'level1'});
  assert.ok(loadText(restored,save).campaign.won);
  assert.equal(restored.made.bread,w.made.bread);
  game.start('level1',save);
  assert.equal(game.tick(1).won,true);
});

test('an overdue tithe produces the same defeat at the same simulation step',()=>{
  const w=new World(11,{scenario:'level7'});
  game.start('level7');
  for(let t=0;t<3000&&!w.lost;t++) {
    for(let j=0;j<20;j++)w.update(.05);
    assert.equal(game.tick(1).lost,w.lost);
  }
  assert.equal(w.lost,'time');
});

test('Highcrag workshop orders, engine cancellation, recruitment and the marketplace',()=>{
  const setup=game.start('level12');
  const w=new World(11,{scenario:'level12'});
  const find=kind=>w.buildings.find(b=>b.type===kind&&!b.team);
  const engine=find('siegeshop'),smith=find('weaponsmith'),barracks=find('barracks'),market=find('market');
  assert.ok(!setup.goods.includes('horse'));
  assert.equal(game.command({op:'trade',id:market.id,key:'plank',other:'horse'}),false);
  assert.equal(game.command({op:'trade',id:market.id,key:'stone',other:'plank'}),w.trade(market,'stone','plank'));
  const item=game.tick(0,smith.id).info.actions.find(a=>a.op==='order').key;
  for(const amount of [5,1,-5]){
    assert.equal(game.command({op:'order',id:smith.id,key:item,amount}),w.order(smith,item,amount));
    assert.equal(game.tick(0,smith.id).info.actions.find(a=>a.key===item).name.endsWith('('+smith.orders[item]+')'),true);
  }
  for(const key of ['catapult','ram','','ram']){
    assert.equal(game.command({op:'engine',id:engine.id,key}),w.buildEngine(engine,key));
    assert.equal(game.tick(0,engine.id).info.actions.some(a=>a.op==='engine'&&a.key===''),!!engine.making);
  }
  for(const key of ['knight','militia','pikeman']){
    assert.equal(game.command({op:'recruit',id:barracks.id,key}),w.recruit(barracks,key));
  }
  let state;
  for(let i=0;i<160;i++){
    w.update(.05);
    state=game.tick(.05,engine.id);
  }
  const copy=new World(11,{scenario:'level12'});
  assert.ok(loadText(copy,game.save()));
  assert.deepEqual(copy.stock,w.stock);
  assert.equal(copy.mustered,w.mustered);
  assert.equal(copy.buildings.find(b=>b.id===engine.id).making,engine.making);
  assert.deepEqual(Array.from(state.squads,s=>s.count),w.battle.squads.filter(s=>!s.team&&s.units.length).map(s=>s.units.length));
});

test('a palisade can be upgraded to stone and removed without changing the original footprint',()=>{
  const map=game.start('level11');
  const w=new World(11,{scenario:'level11'});
  const choices=map.groups.flatMap(g=>g.items.map(item=>item.key));
  assert.ok(choices.includes('palisade')&&choices.includes('wall'));
  let x,z;
  outer:for(z=24;z<54;z++)for(x=17;x<52;x++)if(w.canPlace('palisade',x,z))break outer;
  assert.ok(game.command({op:'build',key:'palisade',x,z}));
  w.addBuilding('palisade',x,z);
  assert.ok(game.command({op:'wallCheck',x,z}));
  assert.ok(w.canPlace('wall',x,z));
  assert.ok(game.command({op:'build',key:'wall',x,z}));
  w.addBuilding('wall',x,z);
  const ring=w.ringAt(x,z);
  assert.equal(game.tick(0).buildings.find(b=>b.id===ring.id).kind,ring.type);
  assert.equal(game.command({op:'unwall',x,z}),w.demolish(ring));
  assert.equal(game.command({op:'wallCheck',x,z}),false);
});

test('the HUD shows only selectable squads, their real strength, and current building actions',()=>{
  for(const name of ['battle','town','siege',...missions]){
    game.start(name);
    const frame=game.tick(.05,-1);
    // Save envelopes carry a wall-clock timestamp. Compare the simulation and campaign.
    const contents=()=>{const {world,extra}=JSON.parse(game.save());return JSON.stringify({world,extra});};
    const before=contents();
    const hud=game.interfaceState(-1);
    assert.deepEqual(Array.from(hud.battle?.squads||[],s=>[s.id,s.team,s.units.length,s.cols]),
      Array.from(frame.squads,s=>[s.id,0,s.count,s.cols]),name);
    assert.deepEqual(Array.from(hud.goals,s=>s.done),Array.from(frame.goals,s=>!!s.done));
    for(const building of new Map(frame.buildings.map(b=>[b.kind,b])).values()){
      const projection=game.interfaceState(building.id);
      assert.equal(projection.picked.id,building.id);
      assert.equal(projection.picked.type,building.kind);
      assert.doesNotThrow(()=>JSON.stringify(projection));
    }
    assert.equal(contents()===before,true,name+' UI must leave the world unchanged');
  }
});

test('home restores the original framing independently of the saved lens',()=>{
  const start=game.start('level1');
  const zoomed={...start.cam,dist:6.1,tx:24,tz:30};
  const restored=game.start('level1',game.save(zoomed));
  assert.equal(restored.cam.dist,6.1);
  assert.deepEqual(restored.home,start.cam);
  assert.ok(restored.menuCam.dist>0);
});

test('visible construction, timber, pickup and demolition follow the original job and target',()=>{
  game.start('level1');
  game.tick(0);
  assert.ok(game.command({op:'build',key:'woodcutter',x:34,z:35}));
  const id=game.last;
  let stage=0,done=false,cut=false,landed=false,trim=false,lift=false,target;
  for(let i=0;i<430;i++){
    const f=game.tick(.1);
    const b=f.buildings.find(e=>e.id===id);
    assert.ok(b.progress>=stage);
    stage=b.progress;
    const liftHouse=f.impacts.find(e=>e.kind==='built'&&e.id===id);
    if(liftHouse){
      assert.equal(stage,1);
      assert.equal(done,false);
      done=true;
    }
    const tree=f.impacts.find(e=>e.kind==='treeFall');
    if(tree){
      assert.ok(done);
      assert.equal(tree.active,false);
      cut=true;target=tree;
      assert.ok(f.land&&!f.land.trees.some(e=>e.id===target.id));
    }
    if(!cut)continue;
    const log=f.timber.find(e=>e.id===target.id);
    if(log){
      assert.equal(log.x,target.x);assert.equal(log.z,target.z);
      assert.equal(log.kind,target.anim);
      if(log.elapsed>=1.75)landed=true;
      if(log.progress>0&&log.progress<1){assert.ok(landed);trim=true;}
    }else if(f.people.some(e=>e.kind==='woodcutter'&&e.carry==='log')){
      lift=true;break;
    }
  }
  assert.ok(done&&cut&&landed&&trim&&lift);
  assert.ok(game.command({op:'demolish',id}));
  const f=game.tick(0);
  assert.ok(f.impacts.some(e=>e.kind==='razed'&&e.id===id&&!e.quiet));
  assert.ok(!f.buildings.some(e=>e.id===id));
});

test('grain, reaping strokes and gathering match the active fields through a saved harvest',()=>{
  game.start('town');
  const original=new World(11,{scenario:'town'});
  let plots,cut=false,bound=false,carried=false;
  for(let n=0;n<110;n++){
    const shot=game.tick(.1);
    original.update(.05);original.update(.05);
    if(shot.land)plots=shot.land.fields;
    assert.equal(plots.length,original.fields.size);
    for(const [i,f] of Array.from(original.fields.values()).entries()){
      assert.equal(plots[i].id,f.id);
      assert.ok(Math.abs(shot.grain[i]-f.growth)<.00006);
    }
    for(const u of shot.people.filter(u=>u.kind==='farmer')){
      if(u.carry==='grain')carried=true;
      if(!u.plot)continue;
      const f=original.units.find(p=>p.id===u.id);
      assert.equal(f.target.id,u.plot);
      assert.ok(Math.abs(u.elapsed+f.timer-(u.anim==='bind'?2.2:3))<.0001);
      if(u.anim==='work'&&u.elapsed>1&&!cut){
        cut=true;
        game.start('town',game.save());
        const recovered=game.tick(0);
        const restored=recovered.people.find(p=>p.id===u.id);
        assert.equal(restored.plot,u.plot);
        assert.equal(restored.elapsed,u.elapsed);
        assert.deepEqual(recovered.grain,shot.grain);
      }
      if(u.anim==='bind')bound=true;
    }
  }
  assert.ok(cut&&bound&&carried);
});

test('the visible parcel tracks both handoffs and reloads without changing ownership',()=>{
  game.start('town');
  const reference=new World(11,{scenario:'town'});
  const seen=new Set(),saved=new Set();
  for(let i=0;i<410;i++){
    const frame=game.tick(.05);
    reference.update(.05);
    for(const e of frame.people)if(e.exchange){
      const u=reference.units.find(o=>o.id===e.id);
      assert.equal(e.exchange,u.task.res);
      assert.equal(e.carry,u.carry);
      assert.equal(e.anim,u.anim);
      assert.ok(Math.abs(e.elapsed-(.8-u.task.act))<.0001);
      const key=e.anim+(e.carry?' full':' empty');
      seen.add(key);
      if(e.elapsed>.16&&e.elapsed<.69&&!saved.has(key)){
        saved.add(key);
        game.start('town',game.save());
        const loaded=game.tick(0);
        const a=loaded.people.find(o=>o.id===e.id);
        for(const k of ['anim','elapsed','exchange','carry'])assert.equal(a[k],e[k]);
        assert.equal(loaded.stock,frame.stock);
      }
    }
  }
  assert.deepEqual([...seen].sort(),['putdown empty','putdown full','take empty','take full']);
  assert.deepEqual(saved,seen);
});
