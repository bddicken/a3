import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spectrum} from '../Pipeline/spectrum.mjs';
import {spume,sand} from '../Pipeline/spume.mjs';
import {TREE_VARIANTS} from '../../src/nature.js';

const asset=name=>readFileSync(new URL('../Assets/Resources/Baked/'+name+'.bytes',import.meta.url));

// Check the actual files the player reads, including the conversion to
// Unity's coordinates. Only inspect static, non-skinned sections here.
function bounds(name,material){
  const data=asset(name);
  let offset=data.readUInt32LE(0)+4;
  const {entries}=JSON.parse(data.toString('utf8',4,offset));
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const part of entries){
    assert.ok(!part.skin);
    if(part.label==='main'&&(!material||material===part.key)){
      for(let i=0;i<part.count;i++)for(let axis=0;axis<3;axis++){
        const v=data.readFloatLE(offset+i*32+axis*4);
        min[axis]=Math.min(min[axis],v);
        max[axis]=Math.max(max[axis],v);
      }
    }
    offset+=part.count*36+(part.indices||0)*4;
  }
  assert.equal(offset,data.length,name);
  assert.ok([...min,...max].every(Number.isFinite),name);
  return {min,max};
}

test('decorated bays meet at the tile edges and leave the adjacent lane clear',()=>{
  const shapes=['wall','foe_wall','palisade','palisadebay0','palisadebay1'];
  for(let i=0;i<5;i++)shapes.push('wallbay'+i);
  for(const name of shapes){
    const {min,max}=bounds(name);
    assert.ok(Math.abs(min[0]+.5)<.003&&Math.abs(max[0]-.5)<.003,name);
    assert.ok(min[2]>-.5&&max[2]<.5,name);
    assert.ok(min[1]<0&&max[1]>1.5,name);
  }
  for(const kind of ['wall','palisade']){
    const {min,max}=bounds(kind+'run');
    assert.ok(min[2]<=-.5&&max[2]>=-.01,kind);
    // The diagonal uses the same span with the player's length multiplier.
    assert.ok(-min[2]*1.415>=Math.SQRT1_2,kind);
  }
});

test('every forest silhouette matches its distant crown and leaves room for the axe',()=>{
  for(const [species,forms] of Object.entries(TREE_VARIANTS))for(let i=0;i<forms.length;i++){
    const tree=species+i;
    const close=bounds(tree,'canopy'),far=bounds(tree+'_far','canopy');
    if(species.startsWith('oak'))assert.ok(close.min[1]>1.3,tree);
    for(const side of ['min','max'])for(let axis=0;axis<3;axis++){
      assert.ok(Math.abs(close[side][axis]-far[side][axis])<(axis===1?.15:.2),tree);
    }
  }
});

test('young trees, the old oak and the spruce spire have distinct proportions',()=>{
  const height=name=>bounds(name,'canopy').max[1];
  const width=name=>{const {min,max}=bounds(name,'canopy');return (max[0]-min[0]+max[2]-min[2])/2;};
  for(const kind of ['birch','poplar','pine'])assert.ok(height(kind+1)<height(kind+0)-.25,kind);
  assert.ok(width('oakA2')>width('oakA0')+.16);
  assert.ok(height('oakA2')>height('oakA3')+.7);
  assert.ok(height('pine2')>height('pine3')+1.5);
  assert.ok(width('pine2')<width('pine3')*.75);
});

test('the baked wave slopes and crests agree with the wrapped height field',()=>{
  const size=512,bytes=asset('Billows');
  assert.deepEqual(bytes,spectrum(size));
  const height=(x,z)=>bytes[4*((x+size)%size+((z+size)%size)*size)+3];
  // Cross all four seams. Use two texels on either side to resolve crest
  // curvature above the quantisation noise of the 8-bit height channel.
  const metric=Array.from({length:3},()=>({a:0,b:0,cross:0}));
  for(let z=0;z<size;z++)for(let x=0;x<size;x++){
    const l=height(x-2,z),r=height(x+2,z),b=height(x,z-2),t=height(x,z+2);
    const derived=[l-r,b-t,4*height(x,z)-l-r-b-t];
    for(let i=0;i<3;i++){
      const m=metric[i],sample=bytes[(z*size+x)*4+i]-127.5;
      m.a+=derived[i]**2;m.b+=sample**2;m.cross+=derived[i]*sample;
    }
  }
  for(const {a,b,cross} of metric)assert.ok(cross/Math.sqrt(a*b)>.98);
});

for(const [name,make] of [['Spume',spume],['Shingle',sand]])
test(name+' maps are reproducible and join continuously on both axes',()=>{
  const n=512,bytes=asset(name);
  assert.deepEqual(bytes,make(n));
  const at=(x,z,c)=>bytes[4*(z*n+x)+c];
  for(let c=0;c<4;c++){
    let interior=0,across=0,along=0;
    for(let j=0;j<n;j++){
      across+=Math.abs(at(0,j,c)-at(n-1,j,c));
      along+=Math.abs(at(j,0,c)-at(j,n-1,c));
      for(let i=1;i<n;i++)interior+=Math.abs(at(i,j,c)-at(i-1,j,c));
    }
    const typical=interior/(n-1);
    assert.ok(typical>n&&across<1.32*typical&&along<1.32*typical);
  }
});

test('foam, wave-driven hulls and surf audio share the same clock',async()=>{
  const {breakerScript}=await import('../Pipeline/breaker.mjs');
  const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
  const master=read('Pipeline/breaker.hlsl');
  assert.equal(read('Assets/Resources/Baked/Breaker.hlsl'),master);
  assert.ok(read('Assets/Resources/Baked/Enamel.hlsl').includes(master));
  assert.equal(read('Assets/Scripts/Breaker.cs'),breakerScript());
});

test('the tide line has solid skerries, driftwood, shells and flowering dune grass',()=>{
  for(const [name,count,minHeight] of [['skerry',4,.24],['shelf',4,.65],['wrack',3,.111],['strand',4,.018],['marram',3,.103]]){
    for(let i=0;i<count;i++){
      const {min,max}=bounds(name+i);
      assert.ok(max[1]-min[1]>=minHeight,name+i);
      assert.ok(max[0]-min[0]<=1.65,name+i);
    }
  }
});

test('beach stones keep rounded normals across their paint and texture seams',()=>{
  for(const name of ['pebbles0','pebbles1','pebbles2']){
    const data=asset(name);
    let offset=data.readUInt32LE(0)+4;
    const {entries}=JSON.parse(data.toString('utf8',4,offset));
    const vectors=new Map();
    let shared=0;
    for(const part of entries){
      if(part.key==='flint'){
        for(let i=0;i<part.count;i++){
          const at=offset+i*32;
          const point=data.toString('hex',at,at+12);
          const n=[12,16,20].map(k=>data.readFloatLE(at+k));
          assert.ok(Math.abs(Math.hypot(...n)-1)<.001,`${name} normal ${i}`);
          const other=vectors.get(point);
          if(other&&other.reduce((sum,v,k)=>sum+v*n[k],0)>.982)shared++;
          vectors.set(point,n);
        }
      }
      offset+=part.count*36+(part.indices||0)*4;
    }
    assert.ok(shared>vectors.size&&vectors.size>100,name);
  }
});
