import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogue} from '../Pipeline/register.mjs';

const baked=new URL('../Assets/Resources/Baked/',import.meta.url);
const register=await catalogue();
const pieces=register.flatMap(group=>group.items);
const byId=id=>pieces.find(item=>item.id===id);

function unpack(name){
  const data=readFileSync(new URL(name+'.bytes',baked));
  return JSON.parse(data.toString('utf8',4,data.readUInt32LE(0)+4));
}

test('all browser references and native exhibits have unambiguous numbers and selections',()=>{
  const groups={B:41,V:29,D:4,T:20,R:9,G:4,P:27,C:27,E:4,M:12};
  for(const [group,n] of Object.entries(groups))for(let i=1;i<=n;i++){
    const id=group+'-'+String(i).padStart(2,'0');
    assert.ok(byId(id)?.title,id);
  }
  assert.equal(new Set(pieces.map(item=>item.id)).size,pieces.length);
  assert.equal(new Set(pieces.map(item=>item.key+'/'+item.look)).size,pieces.length);
  assert.equal(byId('B-38').key,'other:catapult');
  assert.equal(byId('B-40').key,'building:palisade');
  assert.equal(byId('D-02').look,1);
  assert.equal(byId('V-29').key,'person:knight');
  assert.equal(byId('C-18').key,'goods:axe');
  assert.equal(byId('P-15').key,'piece:bench_anvil');
  assert.equal(byId('P-27').key,'piece:camp_supplies');
});

test('the shipped miniatures and display meshes are present and nonempty',()=>{
  for(const {icon,id} of pieces){
    const png=readFileSync(new URL('Icons/'+icon+'.png',baked));
    assert.equal(png.readUInt32BE(0),0x89504e47,id);
    assert.equal(png.readUInt32BE(16),144,id);
    const name=icon.replace(/^folk_dragon/,'dragon');
    const {entries}=unpack(name);
    assert.ok(entries.some(e=>e.label==='main'&&e.count>=3),name);
  }
  assert.ok(unpack('ground_water').entries.some(e=>e.key==='sea'&&e.count>2000));
  for(const k of ['road','yard','meadow'])assert.ok(unpack('ground_'+k).plants.length>75,k);
});

test('the four saddle horses keep their walking, galloping and rearing clips',()=>{
  for(let i=0;i<4;i++){
    const horse=unpack('folk_horse'+i);
    const rider=unpack((i<2?'folk_scout':'folk_knight')+i);
    assert.equal(horse.bones,rider.bones);
    assert.deepEqual(horse.clips.map(clip=>clip.name).sort(),['charge','cheer','idle','walk']);
    assert.ok(horse.entries.every(e=>e.skin));
    for(const k of ['main','far','tiny']){
      const count=m=>m.entries.filter(e=>e.label===k).reduce((n,e)=>n+e.count,0);
      assert.ok(count(horse)>150&&count(horse)<count(rider),k);
    }
  }
});
