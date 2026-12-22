import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BUILDINGS} from '../../src/world.js';

function architecture(name){
  const f=readFileSync(new URL('../Assets/Resources/Baked/'+name+'.bytes',import.meta.url));
  const size=f.readUInt32LE();
  let pos=4+size;
  const {entries,height}=JSON.parse(f.toString('utf8',4,pos));
  const courses=new Set();
  for(const {label,count,indices} of entries){
    if(label!=='main')break;
    const tags=f.subarray(pos+count*32,pos+count*36);
    const tris=pos+count*36;
    function tag(k){
      const index=indices?f.readUInt32LE(tris+k*4):k;
      if(index>=count)assert.fail(name+' vertex outside mesh');
      return tags[index*4+3];
    }
    for(let i=0;i<(indices||count);i+=3){
      const a=tag(i);
      if(a!==tag(i+1)||a!==tag(i+2))assert.fail(name+' triangle straddles two build stages');
      if(a>=48)assert.fail(name+' unknown lift '+a);
      courses.add(a);
    }
    pos=tris+indices*4;
  }
  assert.ok(Number.isFinite(height)&&height>0,name);
  return courses;
}

test('all architectural triangles survive their construction and collapse partitions',()=>{
  for(const name of Object.keys(BUILDINGS)){
    const home=architecture(name);
    if(!['wall','palisade'].includes(name))assert.ok(home.size>5,name);
    if(['dragonfarm','watchtower','bastion','keep','walltower','gate','barracks','chapel','palace','weaponsmith','inn','stables'].includes(name)){
      const rival=architecture('foe_'+name);
      assert.ok(rival.size>5,'foe_'+name);
    }
  }
});
