// Render the score, environmental beds and every recorded take. A small
// catalogue lets the player choose a different performance at each contact.
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import audio from '../../src/audio-baked.js';
import {decode,wav,Hz} from './wave.mjs';
import {contacts} from './contacts.mjs';
import {score} from './score.mjs';
import {effects,weather} from './foley.mjs';
import {surf} from './surf.mjs';
import {bowWave,seafaring} from './seafaring.mjs';

const work=mkdtempSync(join(tmpdir(),'acre-'));
const folder=fileURLToPath(new URL('../Assets/Resources/Baked/Score/',import.meta.url));
mkdirSync(folder,{recursive:true});
const library=new Map(),clips={};
function add(name,data,rate=[1,1],strength=1){
  const a=library.get(name)||[];
  if(!a.length){
    library.set(name,a);
    clips[name]={name,min:rate[0],max:rate[1],takes:[]};
  }
  if(!data.length||data.some(x=>!Number.isFinite(x)))throw Error('Invalid clip '+name);
  const clip=clips[name],key=a.length?name+'-'+a.length:name;
  a.push(data);
  // Balance repeated takes without flattening expressive emphasis.
  clip.takes.push({key,gain:strength});
  wav(folder+key+'.wav',data);
}
function recordings(){
  const path=fileURLToPath(new URL('../../public/audio/'+audio.sfx.file,import.meta.url));
  const tape=decode(path,join(work,'effects.wav'),1);
  let at=0;
  for(let i=1;i<audio.markWithin*Hz;i++)if(Math.abs(tape[i])>Math.abs(tape[at]))at=i;
  const shift=Math.abs(tape[at])>4915?at-Math.round(audio.mark*Hz):0;
  for(const [name,clip] of Object.entries(audio.sfx.clips)){
    for(const [start,duration,strength] of clip.takes){
      const a=Math.round(start*Hz)+shift,n=Math.round(duration*Hz);
      add(name,Float32Array.from(tape.subarray(a,a+n),s=>s/32768),clip.rate,strength);
    }
  }
  effects(library,add);
  contacts(work,library,add);
  for(const rock of [false,true])for(let take=0;take<4;take++)
    add(rock?'rockbreak':'beachbreak',surf(rock,take),[.931,1.083]);
  seafaring(library,add);
  for(const {takes} of Object.values(clips)){
    const average=takes.reduce((sum,t)=>sum+t.gain,0)/takes.length;
    for(const take of takes)take.gain=+Math.sqrt(take.gain/average).toFixed(4);
  }
  writeFileSync(folder+'Library.json',JSON.stringify({clips:Object.values(clips)}));
  wav(folder+'sea.wav',weather(true),2);
  wav(folder+'wind.wav',weather(false),2);
  wav(folder+'wash.wav',bowWave(),2);
  console.log(Object.keys(clips).length,'effects,',Object.values(clips).reduce((n,a)=>n+a.takes.length,0),'takes');
}
try{
  if(!process.argv.includes('--effects')){
    score(folder,work);
    for(const key of ['theme-day','theme-night'])for(const ext of ['.wav','.wav.meta'])
      rmSync(folder+key+ext,{force:true});
  }
  if(!process.argv.includes('--music'))recordings();
}finally{rmSync(work,{recursive:true,force:true});}
