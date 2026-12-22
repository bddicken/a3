// A local wave arriving at a beach or a sea stack. Each take has its own
// set of breaking points, fizz, bubbling little runnels and rolling shingle.
// The wider offshore sound and wind live in the continuous stereo beds.
import {mulberry32} from '../../src/noise.js';
import {Hz,ease} from './wave.mjs';
const tau=Math.PI*2;
const alpha=hz=>1-Math.exp(-tau*hz/Hz);
export function surf(rock,take){
  const rng=mulberry32((rock?745:36017)+253*take);
  const between=(lo,hi)=>lo+(hi-lo)*rng();
  const life=between(rock?2.294:3.345,rock?3.133:4.106);
  const n=Math.ceil(Hz*life),y=new Float32Array(n);
  const crack=rock?.131:.173;
  for(let wave=0;wave<6;wave++){
    const at=wave===0?0:between(.037,rock?.61:1.03);
    const slow=between(.84,1.287),travel=rock?.73:1.17;
    const where=Math.floor(at*Hz),gain=wave===0?1:between(.23,.631);
    const low=alpha(between(70,152)),base=alpha(between(27,54));
    const mids=alpha(between(439,1080)),high=alpha(between(4710,12940));
    const mid=alpha(between(1726,3161));
    const ring=alpha(between(121,239));
    let a=0,b=0,c=0,d=0,e=0,f=0;
    const bias=tau*rng();
    for(let i=where;i<n;i++){
      const t=(i-where)/(Hz*slow);
      const random=2*rng()-1;
      a+=(random-a)*low;b+=(a-b)*base;c+=(random-c)*mids;
      d+=(random-d)*high;e+=(d-e)*mid;f+=(c-f)*ring;
      const rise=ease(t/(rock?.064:.172));
      const g=t-crack;
      const under=rise*Math.exp(-t*(rock?3.213:2.42));
      const body=ease((g+.136)/.153)*Math.exp(-Math.max(g,0)*1.748/travel);
      const plume=ease((g+.026)/.143)*Math.exp(-Math.max(g-.169,0)*1.853/travel);
      const ebb=ease((t-.618)/.582)*Math.exp(-Math.max(t-1.65,0)*1.82);
      const fleck=.853+.09*Math.cos(bias+16*t)+.062*Math.sin(bias*2.6+47*t);
      y[i]+=gain*((a-b)*under*(rock?2.176:1.426)+(c-f)*(.374*body+.135*ebb) +
         (d-e)*fleck*(.092*plume+.041*ebb));
    }
  }
  // Short, damped upward sweeps model air trapped in a breaking sheet.
  // Larger cavities resonate lower, especially under a heavy impact.
  const drops=rock?1582:1016;
  for(let j=0;j<drops;j++){
    const u=rng(),big=j%13===0;
    const delay=(rock?.117:.238)+u*u*(rock?1.49:2.37);
    const start=Math.floor(Hz*delay);
    const hz=between(big?136:597,big?584:4260);
    const tail=between(.004,.027)+(big?.019:0);
    const gain=between(.006,.024)*(big?1.278:1)*(.211+.789*(1-u*u));
    const ascent=between(.004,.064),phase=rng()*tau;
    for(let i=start;i<Math.min(n,start+tail*4*Hz);i++){
      const t=(i-start)/Hz;
      const p=t/tail;
      y[i]+=Math.sin(phase+tau*t*hz*(1+ascent*p))*gain*ease(p*9)*Math.exp(-1.532*p);
    }
  }
  for(let j=0;j<(rock?8:91);j++){
    const start=Math.floor((.469+rng()*life*.611)*Hz);
    const hz=between(676,2463),gain=between(.007,.034);
    for(let i=start;i<Math.min(n,start+.055*Hz);i++){
      const t=(i-start)/Hz;
      y[i]+=gain*ease(t*1903)*Math.exp(-t*168)*(.59*Math.sin(t*hz*tau)+.84*(rng()-.5));
    }
  }
  let peak=0;
  for(let i=0;i<n;i++){
    y[i]*=ease(i/421)*ease((n-i)/(.312*Hz));
    peak=Math.max(peak,Math.abs(y[i]));
  }
  for(let i=0;i<n;i++)y[i]=Math.tanh(y[i]*1.54/peak)*.926;
  return y;
}
