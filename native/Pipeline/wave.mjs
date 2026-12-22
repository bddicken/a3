// PCM at 48 kHz throughout the offline score and effects bakes.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
export const Hz=48000;
export const clamp=x=>Math.min(1,Math.max(0,x));
export const ease=x=>clamp(x)**2*(3-2*clamp(x));
export function decode(path,temp,channels){
  execFileSync('afconvert',['-f','WAVE','-d','LEI16@48000','-c',String(channels),path,temp]);
  const wav=readFileSync(temp);
  let i=12;
  while(i+8<=wav.length&&wav.toString('ascii',i,i+4)!=='data'){
    const size=wav.readUInt32LE(i+4);
    i+=8+size+size%2;
  }
  if(i+8>wav.length)throw Error('No PCM data in '+path);
  return new Int16Array(wav.buffer,wav.byteOffset+i+8,wav.readUInt32LE(i+4)/2);
}
export function wav(file,data,channels=1){
  const n=data.length;
  const b=Buffer.allocUnsafe(44+2*n);
  b.write('RIFF');b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(channels,22);
  b.writeUInt32LE(Hz,24);b.writeUInt32LE(Hz*channels*2,28);
  b.writeUInt16LE(channels*2,32);b.writeUInt16LE(16,34);
  b.write('data',36);b.writeUInt32LE(2*n,40);
  const pcm=new Int16Array(b.buffer,b.byteOffset+44,n);
  if(data instanceof Int16Array)pcm.set(data);
  else for(let i=0;i<n;i++)pcm[i]=Math.max(-32767,Math.min(32767,Math.round(data[i]*32767)));
  writeFileSync(file,b);
}
