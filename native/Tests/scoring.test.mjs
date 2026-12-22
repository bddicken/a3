import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {length} from '../Pipeline/score.mjs';
import {Hz} from '../Pipeline/wave.mjs';
import browser from '../../src/audio-baked.js';

const score=name=>readFileSync(new URL('../Assets/Resources/Baked/Score/'+name,import.meta.url));
function pcm(name,channels){
  const buf=score(name+'.wav');
  assert.equal(buf.readUInt16LE(20),1);
  assert.equal(buf.readUInt16LE(22),channels);
  assert.equal(buf.readUInt32LE(24),Hz);
  assert.equal(buf.readUInt16LE(34),16);
  assert.equal(buf.readUInt32LE(40),buf.length-44);
  const samples=new Int16Array(buf.buffer,buf.byteOffset+44,(buf.length-44)/2);
  let peak=0,power=0;
  for(let i=0;i<samples.length;i++){
    const v=samples[i];
    peak=Math.max(peak,Math.abs(v));
    power+=v*v;
  }
  assert.ok(peak>1024,'silent recording '+name);
  if(channels===2){
    const rms=Math.sqrt(power/samples.length)/32768;
    assert.ok(peak<32200&&rms>.05&&rms<.19,'headroom for '+name);
  }
  return samples.length/(Hz*channels);
}
test('the four orchestrations share an exact beat grid and provide headroom for the field',()=>{
  assert.equal(length,160);
  for(const name of ['green','strait','battle','midnight'])assert.equal(pcm('theme-'+name,2),length);
  for(const name of ['wind','sea','wash','triumph','lament'])assert.ok(pcm(name,2)>6);
});
test('every take in the browser and native sound catalogues has a playable recording',()=>{
  const {clips}=JSON.parse(score('Library.json'));
  const names=new Map(clips.map(c=>[c.name,c]));
  assert.equal(names.size,clips.length);
  const keys=new Set();
  for(const {name,min,max,takes} of clips){
    assert.ok(takes.length>0&&min>0&&max>=min,name);
    for(const {key,gain} of takes){
      assert.ok(!keys.has(key),key);keys.add(key);
      assert.ok(gain>0&&Number.isFinite(gain));
      assert.ok(pcm(key,1)>.005,key);
    }
  }
  for(const [key,entry] of Object.entries(browser.sfx.clips))
    assert.equal(names.get(key).takes.length,entry.takes.length,key);
  for(const key of ['breath','roar','hatch','wing','parry','buckler','tread','canter','march','cheers','blast','reap','chaff','rockbreak','beachbreak','cannon','splinter','plume','launch','founder','timbers','canvas'])
    assert.ok(names.get(key).takes.length,key);
});
