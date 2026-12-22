import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {HULLS,SHIPS} from '../../src/ships.js';
const host={};
const read=name=>fs.readFileSync(new URL('../Assets/Resources/Baked/'+name,import.meta.url));
vm.runInNewContext(read('Rules.txt').toString(),host);
const game=host.acre;
// Whatever comes over the bridge belongs to the other realm: compare copies.
const plain=v=>JSON.parse(JSON.stringify(v));
const header=name=>{const b=read(name+'.bytes');return JSON.parse(b.subarray(4,b.readUInt32LE(0)+4));};
function until(done,most=120){
  let f;
  for(let t=0;t<most;t+=.25)if(done(f=game.tick(.25)))return f;
  assert.fail('never came to pass: '+done);
}
const ours=(f,kind)=>f.ships.filter(s=>!s.team&&s.kind===kind);
const yard=(f,team=0)=>f.buildings.find(b=>b.kind==='shipyard'&&b.team===team);

test('every hull is baked with her sails, her colours and somewhere for everybody to stand',()=>{
  for(const kind of Object.keys(HULLS))for(const side of ['','foe_']){
    const m=header(side+kind);
    assert.ok(m.rig.length&&m.flags.length&&m.height>1.5,side+kind);
    assert.ok(m.rig.every(r=>['square','gaff','jib','lateen'].includes(r.cut)&&r.free>0));
    assert.ok(m.hands.length>=8,'a crew for the '+kind);
    // Sixteen on foot, fewer on horseback, and engines by themselves.
    if(HULLS[kind].room)assert.ok(m.seats.length/4>=HULLS[kind].room&&m.stalls.length/4>=HULLS[kind].room/4&&m.bays.length/4>=1&&m.hold.length===3);
  }
  for(const part of ['piles','jetty','jettyend','slipway','gangplank','flotsam'])assert.ok(header('dock_'+part).entries.length);
  for(const post of ['battery','foe_battery'])assert.ok(header(post).spin.some(s=>s.aim),'guns that turn');
});
test('a hull is laid down in her own yard only, survives a save on the stocks, and is launched once',()=>{
  game.start('level16');
  let f=game.tick(0);
  const id=yard(f).id,before=ours(f,'cutter').length;
  assert.equal(game.command({op:'ship',id:yard(f,1).id,key:'cutter'}),false);
  assert.equal(game.command({op:'ship',id,key:'raft'}),false);
  assert.ok(game.command({op:'ship',id,key:'cutter'}));
  assert.equal(game.command({op:'ship',id,key:'cog'}),false,'one at a time');
  f=game.tick(.1);
  assert.equal(yard(f).making,'cutter');
  assert.equal(game.interfaceState(id).picked.making,'cutter');
  f=until(f=>yard(f).work>.5);
  const save=game.save();
  game.start('level16',save);
  assert.equal(yard(game.tick(0)).work,yard(f).work);
  let slid;
  f=until(f=>(slid=ours(f,'cutter').find(s=>s.slide>=0)));
  assert.ok(f.cues.some(c=>c.name==='launch'));
  assert.equal(yard(f).making,'');
  assert.equal(slid.dir,Math.round(yard(f).pier.dir*1e4)/1e4);
  f=until(f=>ours(f,'cutter').every(s=>s.slide<0),12);
  assert.equal(ours(f,'cutter').length,before+1);
  assert.ok(f.squads.some(s=>s.id===slid.squad&&s.name===slid.name));
});
test('soldiers go aboard, are carried across the sound and put ashore there',()=>{
  game.start('level16');
  let f=game.tick(0);
  const [cog]=ours(f,'cog'),[cutter]=ours(f,'cutter');
  const men=f.squads.filter(s=>['swordsman','crossbowman'].includes(s.kind)),ids=men.map(s=>s.id),count=men.reduce((n,s)=>n+s.count,0);
  const souls=f.population;
  assert.ok(game.command({op:'suits',ids,target:cog.squad}));
  assert.equal(game.command({op:'suits',ids,target:cutter.squad}),false,'no room in a cutter');
  assert.equal(game.command({op:'ashore',ids:[cog.squad]}),false,'nobody to land');
  assert.ok(game.command({op:'move',ids,target:cog.squad,id:-1,x:0,z:0}));
  f=until(f=>ours(f,'cog')[0].crew.length===count&&ours(f,'cog')[0].order!=='board');
  assert.equal(f.population,souls);
  assert.ok(f.people.every(p=>!ids.includes(p.squad)));
  const ui=game.interfaceState(-1).battle.squads.find(s=>s.id===cog.squad);
  assert.equal(ui.units[0].aboard.reduce((n,g)=>n+g.units.length,0),count);
  // Across to the smiths' isle, where nobody minds them.
  assert.ok(game.command({op:'move',ids:[cog.squad],target:-1,id:-1,x:33,z:47}));
  f=game.tick(1);
  assert.ok(ours(f,'cog')[0].course.length>=2&&ours(f,'cog')[0].course.length%2===0);
  f=until(f=>!ours(f,'cog')[0].crew.length);
  const landed=f.people.filter(p=>!p.team&&men.some(s=>s.kind===p.kind)&&p.x>26);
  assert.equal(landed.length,count);
  assert.equal(f.population,souls);
});
test('orders for warships: a course, a broadside to either side, and home for repairs',()=>{
  game.start('level16');
  let f=game.tick(0);
  const pair=ours(f,'cutter'),ids=pair.map(s=>s.squad);
  assert.ok(pair.every(s=>s.reach===HULLS.cutter.guns.range&&s.arc>0&&!s.course.length));
  assert.ok(game.command({op:'move',ids,target:-1,id:-1,x:30,z:38}));
  f=game.tick(2);
  assert.ok(ours(f,'cutter').every(s=>s.course.length>=2&&s.pace>0));
  f=until(f=>ours(f,'cutter').every(s=>!s.course.length),60);
  const [a,b]=ours(f,'cutter');
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2,'they keep clear of one another');
  assert.equal(game.command({op:'suits',ids,id:yard(f).id}),false,'nothing to do there for a sound ship');
  assert.ok(game.command({op:'refit',ids}));
  f=game.tick(.2);
  assert.ok(ours(f,'cutter').some(s=>s.course.length));
  // The enemy's harbour is known of from the start, but not what he does in it.
  assert.ok(yard(f,1)&&f.buildings.some(b=>b.kind==='battery'&&b.team===1&&b.reach>HULLS.galleon.guns.range));
});
test('the plan of a new yard shows where its jetty and slip would go, and nothing inland',()=>{
  game.start('level15');
  game.tick(0);
  let sites=0,inland=0;
  for(let z=30;z<56;z++)for(let x=8;x<36;x++){
    const p=game.berth('shipyard',x,z),fits=game.command({op:'check',key:'shipyard',x,z});
    if(fits){sites++;assert.ok(p.slip&&Math.hypot(p.x1-p.x0,p.z1-p.z0)>1,`${x}, ${z}`);}
    else if(p.x0===undefined)inland++;
  }
  assert.ok(sites>5&&inland>100,`${sites} sites, ${inland} inland`);
  assert.deepEqual(plain(game.berth('sawmill',30,41)),{});
});
test('a cog brings iron home from the isle, and the goods are seen on her and on the jetty',()=>{
  game.start('level15');
  let f=game.tick(0),site;
  for(let z=30;z<56&&!site;z++)for(let x=24;x<36&&!site;x++)if(game.command({op:'check',key:'shipyard',x,z}))site={x,z};
  assert.ok(game.command({op:'build',key:'shipyard',...site}));
  const id=game.last;
  f=until(f=>f.buildings.find(b=>b.id===id).progress===1,260);
  assert.ok(f.goals.find(g=>g.key==='shipyard').done);
  assert.ok(game.command({op:'ship',id,key:'cog'}));
  f=until(f=>ours(f,'cog').some(s=>s.slide<0),200);
  const [cog]=ours(f,'cog'),quay=f.buildings.find(b=>b.kind==='quay'&&!b.team);
  assert.ok(quay.goods.length,'iron waits on the quay');
  assert.ok(game.command({op:'suits',ids:[cog.squad],id:quay.id}));
  assert.ok(game.command({op:'move',ids:[cog.squad],id:quay.id,target:-1,x:quay.x,z:quay.z}));
  f=until(f=>ours(f,'cog')[0].goods.length>=6,120);
  assert.ok(ours(f,'cog')[0].goods.every(k=>typeof k==='string'));
  f=until(f=>f.buildings.find(b=>b.id===id).goods.length>0,120);
  assert.ok(game.interfaceState(-1).stock.iron>=0);
});
