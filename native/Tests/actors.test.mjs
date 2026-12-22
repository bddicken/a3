// Validate the exact mesh and motion bytes consumed by Workshop.cs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Quaternion,Vector3} from 'three';
import {VILLAGER_KINDS} from '../../src/people.js';
import {SOLDIER_KINDS} from '../../src/world.js';
import {STATS} from '../../src/battle.js';

function model(name,checkSkin=false){
  const f=readFileSync(new URL('../Assets/Resources/Baked/'+name+'.bytes',import.meta.url));
  const size=f.readUInt32LE();
  let i=4+size;
  const m=JSON.parse(f.toString('utf8',4,i));
  for(const {indices,count,skin} of m.entries){
    if(checkSkin){
      assert.ok(skin);
      for(let j=i+32;j<i+44*count;j+=44){
        let sum=0;
        for(let k=0;k<4;k++){
          if(f[j+k]>=m.bones)assert.fail(name+' joint number outside rig');
          sum+=f.readUInt16LE(j+4+k*2);
        }
        if(Math.abs(sum-65535)>5)assert.fail(name+' unnormalised weights '+sum);
      }
    }
    i+=count*(skin?48:36)+indices*4;
  }
  for(const c of m.clips||[]){
    const n=c.frames*m.bones*40;
    c.values=new Float32Array(f.buffer.slice(f.byteOffset+i,f.byteOffset+i+n));
    i+=n;
  }
  assert.equal(f.length,i,name+' binary length');
  return m;
}
function tip(m,c,frame,point){
  const off=(frame*m.bones+m.grip)*10;
  const joint=new Vector3().fromArray(c.values,off);
  const rotation=new Quaternion().fromArray(c.values,off+3);
  const scale=new Vector3().fromArray(c.values,off+7);
  return new Vector3(...point).multiply(scale).applyQuaternion(rotation).add(joint).multiplyScalar(1.8);
}
test('the beach birds have separate feet, heads and matched wing pivots',()=>{
  for(const name of ['sandpiper','sandpiperGrey']){
    const {entries}=model(name);
    assert.deepEqual(entries.map(p=>p.label),['main','head','foot','left','right']);
    assert.ok(entries.every(p=>p.indices>0&&p.count>0&&!p.skin));
    assert.equal(entries[3].indices,entries[4].indices);
  }
});

test('all four builds of every role have complete poses, valid joints and three mesh resolutions',()=>{
  let total=0;
  for(const kind of VILLAGER_KINDS)for(let vi=0;vi<4;vi++){
    const name='folk_'+kind+vi;
    const m=model(name,vi===0);
    assert.deepEqual([...new Set(m.entries.map(e=>e.label))],['main','far','tiny'],name);
    const required=['idle','walk','cheer','flourish'];
    if(SOLDIER_KINDS.includes(kind))required.push('charge','fight','die','parry','flinch');
    else required.push('work','haul','lift','pickup','wave','greet');
    for(const action of required)assert.ok(m.clips.some(c=>c.name===action),name+' needs '+action);
    for(const c of m.clips){
      assert.ok(c.frames>=12&&c.marks.every(i=>i>=0&&i<c.frames));
      assert.ok(c.values.every(Number.isFinite));
      if(c.name==='walk'||c.name==='charge')assert.ok(c.length>0);
      for(let i=0;i<c.values.length;i+=10){
        let l=0;
        for(let k=3;k<=6;k++)l+=c.values[i+k]**2;
        if(Math.abs(l-1)>.011)assert.fail(name+' '+c.name+' invalid rotation at '+i/10+' '+l);
      }
      total++;
    }
  }
  assert.ok(total>=VILLAGER_KINDS.length*4*9);
});
test('swords and axes cross the target lane on the combat simulation contact frame',()=>{
  for(const kind of ['swordsman','militia','axeman','knight','scout'])for(let vi=0;vi<4;vi++){
    const m=model('folk_'+kind+vi);
    for(const c of m.clips.filter(c=>['fight','cut'].includes(c.name))){
      const t=c.frames*STATS[kind].at;
      const a=kind==='swordsman'||kind==='knight'?[0,.929,-.03]:[0,.529,-.27];
      const p=tip(m,c,Math.floor(t),a).lerp(tip(m,c,Math.ceil(t),a),t%1);
      assert.ok(Math.abs(p.x)<.175&&p.y>.233&&p.y<1.21&&p.z<-.51,kind+vi+' '+c.name+' '+p.toArray());
    }
  }
});
test('forging, felling and paving retain their tool contact events',()=>{
  for(const [kind,action,n] of [['smith','forge',3],['woodcutter','work',1],['builder','pave',1]]){
    const c=model('folk_'+kind+'0').clips.find(c=>c.name===action);
    assert.equal(c.marks.length,n);
  }
});

test('each carrier grips parcels near the floor and brings them to the correct carry height',()=>{
  for(let i=0;i<4;i++){
    const m=model('folk_carrier'+i);
    m.grip=m.bones-1;
    for(const [take,drop,point,min] of [
      ['take','putdown',[0,.142,-.36],.39],
      ['takeTimber','setTimber',[.27,.65,0],.60],
      ['takeSack','setSack',[.3,.7,0],.60]
    ]){
      for(const name of [take,drop]){
        const c=m.clips.find(o=>o.name===name);
        assert.ok(c.once);
        const down=tip(m,c,Math.round((c.frames-1)*.5),point);
        const up=tip(m,c,name===take?c.frames-1:0,point);
        assert.ok(down.y>=.04&&down.y<.14,name+' floor '+down.y);
        assert.ok(up.y>=min,name+' hand '+up.y);
        for(let f=1;f<c.frames;f++)
          assert.ok(tip(m,c,f,point).distanceTo(tip(m,c,f-1,point))<.224,name+' frame '+f);
      }
    }
  }
});
