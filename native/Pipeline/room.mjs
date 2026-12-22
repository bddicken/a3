// A timber gallery and the longer tail of the hall. The eight delay lines
// return through an orthogonal mixing matrix with progressively darker echoes.
// Run the last few seconds first so every stem can loop without cutting a tail.
import {Hz} from './wave.mjs';
export function hall(audio,send,wet,loop){
  const stride=audio.length;
  const lengths=[1523,1789,1987,2381,2707,2927,3187,3469];
  const N=lengths.reduce((a,b)=>a+b);
  const line=new Float32Array(N);
  const p=new Int32Array(8),stop=new Int32Array(8);
  const low=new Float64Array(8),damp=new Float64Array(8),loss=new Float64Array(8);
  let k=0;
  for(let i=0;i<8;i++){
    p[i]=k;k+=lengths[i];stop[i]=k;
    loss[i]=.35355339*Math.pow(.001,lengths[i]/(Hz*(1.912+(wet-.3)*2.84)));
  }
  for(let j=loop?-Math.min(stride,Hz*8):0;j<stride;j+=2){
    const idx=j<0?stride+j:j;
    const tap=(n,c)=>idx>=n?send[idx-n+c]:loop?send[stride+idx-n+c]:0;
    const l=tap(1666,0)*.82+tap(2878,1)*.511+tap(5582,0)*.33;
    const r=tap(2158,1)*.82+tap(3482,0)*.511+tap(4726,1)*.33;
    for(let i=0;i<8;i++){
      low[i]+=(line[p[i]]-low[i])*.569;
      damp[i]+=(low[i]-damp[i])*.0153;
    }
    const a=low[0]-.76*damp[0],b=low[1]-.76*damp[1],c=low[2]-.76*damp[2],d=low[3]-.76*damp[3];
    const e=low[4]-.76*damp[4],f=low[5]-.76*damp[5],g=low[6]-.76*damp[6],h=low[7]-.76*damp[7];
    const ab=a+b,cd=c+d,ef=e+f,gh=g+h;
    const ba=a-b,dc=c-d,fe=e-f,hg=g-h;
    line[p[0]]=l*.381+loss[0]*(ab+cd+ef+gh);
    line[p[1]]=r*.38 +loss[1]*(ba+dc+fe+hg);
    line[p[2]]=-r*.28+loss[2]*(ab-cd+ef-gh);
    line[p[3]]=l*.271+loss[3]*(ba-dc+fe-hg);
    line[p[4]]=r*.38 +loss[4]*(ab+cd-ef-gh);
    line[p[5]]=-l*.36+loss[5]*(ba+dc-fe-hg);
    line[p[6]]=l*.32 +loss[6]*(ab-cd-ef+gh);
    line[p[7]]=r*.34 +loss[7]*(ba-dc-fe+hg);
    for(let i=0;i<8;i++)if(++p[i]===stop[i])p[i]-=lengths[i];
    if(j>=0){
      audio[j]+=wet*(l*.42+.696*(a+c-e+g));
      audio[j+1]+=wet*(r*.42+.696*(b+d+f-h));
    }
  }
}
// Linked gain keeps solo lines in front, preserving the snap of each attack.
// Use a short look-ahead and a long release across both channels.
export function master(samples,target,loop){
  const len=samples.length;
  let power=0;
  for(let i=0;i<len;i++)power+=samples[i]*samples[i];
  const reference=Math.sqrt(power/len);
  if(!Number.isFinite(reference)||reference<1e-5)throw Error('Empty or invalid recording');
  const ratio=target/reference;
  // A section with many cellos can lean toward the right of the room.
  // Bring the centres back toward the podium without narrowing the image.
  let balance=0;
  for(let i=0;i<len;i+=2)balance+=samples[i]*samples[i]-samples[i+1]*samples[i+1];
  const pan=Math.min(.113,Math.max(-.113,balance/power*.343));
  for(let i=0;i<len;i+=2){samples[i]*=1-pan;samples[i+1]*=1+pan;}
  const head=samples.slice(0,690);
  let energy=0,limiter=1,peak=0,rms=0;
  for(let i=loop?-Math.min(len,Hz*5):0;i<len;i+=2){
    const j=(i+len)%len;
    let k=j+690;
    const source=k>=len&&loop?head:samples;
    if(k>=len)k=loop?k-len:j;
    const l=source[k]*ratio,r=source[k+1]*ratio;
    const v=(l*l+r*r)*.5;
    energy+=(v-energy)*(v>energy?.000458:.000071);
    let level=energy>target*target*1.836?Math.pow(target*target*1.836/energy,.177):1;
    const wanted=.898/Math.max(.898,Math.abs(l),Math.abs(r));
    limiter=Math.min(wanted,limiter+(1-limiter)*.000086);
    if(i<0)continue;
    level*=ratio*(.37+.63*limiter);
    for(let t=0;t<2;t++){
      const x=samples[i+t]*level;
      const s=Math.abs(x)<.66?x:Math.sign(x)*(.66+.275*Math.tanh((Math.abs(x)-.66)*3.63636));
      samples[i+t]=s;peak=Math.max(peak,Math.abs(s));rms+=s*s;
    }
  }
  return {rms:Math.sqrt(rms/len),peak};
}
