// Ships and their guns. The timbers are resonators excited by dry joints
// slipping past each other; the water is filtered noise. A random source of
// its own, so that no other take changes when one of these does.
import {mulberry32} from '../../src/noise.js';
import {Hz,ease} from './wave.mjs';
import {finish,impact,layer,lowNoise,swish} from './foley.mjs';

const tau=2*Math.PI,samples=t=>Math.round(Hz*t);
const over=(t,a,b)=>ease((t-a)/(b-a));
function resonator(freq,width){
  const r=Math.exp(-Math.PI*width/Hz),c=2*r*Math.cos(tau*freq/Hz);
  let a=0,b=0;
  return x=>{
    const y=(1-r)*x+c*a-r*r*b;
    b=a;a=y;
    return y;
  };
}
// Oak on oak: a run of small slips, slower as the strain goes off it. Each is
// a dry tick that the planks round it answer.
function groan(rng,y,at,span,volume,pitch){
  const body=[[1,.17,1],[2.31,.13,1.24],[4.62,.11,.93],[8.87,.13,.44]]
    .map(([k,w,g])=>{const f=pitch*k*(.95+.1*rng());return [resonator(f,f*w),g];});
  const from=27+rng()*24,to=from*(.36+rng()*.31),bend=.8+rng()*.5,n=samples(span);
  const cry=new Float32Array(n);
  let phase=1,tick=0,peak=0;
  for(let i=0;i<n;i++){
    const u=i/n;
    phase+=(from+(to-from)*u**bend+from*.21*Math.sin(u*11.3))/Hz;
    if(phase>=1){phase-=1;tick=.45+.55*rng();}
    tick*=.9832;
    const x=tick*(2*rng()-1);
    let s=0;
    for(const [ring,g] of body)s+=g*ring(x);
    cry[i]=s*Math.sin(Math.PI*u**.71)**1.3;
    peak=Math.max(peak,Math.abs(cry[i]));
  }
  layer(y,cry,at,volume/peak);
}
// Water thrown up, and coming down again as rain.
function plunge(rng,y,at,size,volume){
  const low=lowNoise(rng),sheet=lowNoise(rng),rain=lowNoise(rng);
  let phase=0;
  for(let i=0,s=samples(at);s+i<y.length;i++){
    const t=i/Hz/size;
    phase+=tau*(53+109*Math.exp(-t*25))/size/Hz;
    const up=ease(t/.037)*Math.exp(-t*7.8),down=over(t,.2,.47)*Math.exp(-Math.max(0,t-.31)*3.3);
    y[s+i]+=volume*(Math.sin(phase)*Math.exp(-t*15)*.76+low(690,71)*Math.exp(-t*8.3)*2.3
      +sheet(2350/size,310/size)*up*1.61+rain(3900,760)*down*.93);
  }
  for(let n=0;n<64*size;n++){
    const s=samples(at+size*(.21+1.15*rng()**1.3)),f=820+2900*rng(),rise=1+rng()*1.7;
    const gain=volume*(.021+.066*rng());
    for(let i=0;i<samples(.034)&&s+i<y.length;i++){
      const t=i/Hz;
      y[s+i]+=gain*Math.sin(tau*f*t*(1+rise*t*9))*Math.exp(-t*171)*ease(t*1400);
    }
  }
}
// A gun over open water: the crack, the push of the air, and then the shores
// giving it back, each time later and duller.
function report(rng){
  const y=new Float32Array(samples(2.94)),air=lowNoise(rng),bank=lowNoise(rng),bark=lowNoise(rng);
  const pitch=43+rng()*9;
  let phase=0,mouth=0;
  for(let i=0;i<y.length;i++){
    const t=i/Hz;
    phase+=tau*pitch*(.81+2.66*Math.exp(-t*31))/Hz;
    mouth+=tau*pitch*(2.9+6.1*Math.exp(-t*39))/Hz;
    y[i]=(2*rng()-1)*Math.exp(-t*214)*1.16
      +Math.tanh(2.6*Math.sin(phase))*Math.exp(-t*8.1)*ease(t*900)*.79
      +Math.tanh(1.8*Math.sin(mouth))*Math.exp(-t*17)*ease(t*1300)*.61
      +bark(1130,205)*Math.exp(-t*12.4)*3.6
      +air(4300*Math.exp(-t*13)+305,61)*Math.exp(-t*6.1)*4.3;
  }
  const dull=new Float32Array(samples(.66));
  for(let i=0,a=0;i<dull.length;i++){
    a+=(y[i]-a)*.071;
    dull[i]=a*ease(i/Hz/.013)*ease((dull.length-i)/Hz/.2);
  }
  for(let k=0,at=.17+rng()*.06,g=.46;k<6;k++,g*=.71){
    for(let j=0;j<3;j++)layer(y,dull,at+rng()*.06,g*(.4+.22*rng()),1.05-k*.055);
    at+=.19+.13*rng();
  }
  for(let i=0;i<y.length;i++){
    const t=i/Hz;
    y[i]+=bank(171,31)*3.1*over(t,.13,.5)*Math.exp(-t*1.86);
  }
  return y;
}
export function seafaring(library,add){
  const rng=mulberry32(40317);
  const take=k=>{const a=library.get(k);return a[Math.floor(rng()*a.length)];};
  function build(name,n,seconds,make,min=.93,max=1.07,peak){
    for(let i=0;i<n;i++){
      const y=new Float32Array(samples(seconds));
      add(name,finish(make(y,i)||y,peak),[min,max]);
    }
  }
  build('cannon',5,0,()=>report(rng),.9,1.12);
  // A ball through a ship's side, and what it carries away with it.
  build('splinter',4,1.52,y=>{
    layer(y,impact(rng,1.09,true),0,.72,.92+rng()*.2);
    layer(y,take('fracture'),.006,.81,.7+rng()*.24);
    layer(y,take('limb'),.021,.57,.61+rng()*.2);
    layer(y,take('crash'),.034,.31,.74+rng()*.2);
    for(let i=0;i<5;i++)layer(y,take(i%2?'limb':'tap'),.13+.66*rng(),.07+.12*rng(),.9+rng()*.8);
    plunge(rng,y,.24+.09*rng(),.62,.19);
  },.9,1.1);
  build('plume',5,1.72,y=>plunge(rng,y,0,.91+rng()*.24,1),.87,1.14);
  // The shores are struck away. She starts, gathers way down the greased
  // timbers, and goes in with the sea thrown out on either side.
  build('launch',2,5.1,(y,k)=>{
    for(let i=0;i<3;i++)layer(y,take('knock'),.02+i*.21+.03*rng(),.59,.72+rng()*.12);
    groan(rng,y,.39,1.21,.62,143+k*17);groan(rng,y,1.06,1.31,.43,191+k*9);
    const slide=lowNoise(rng),rub=lowNoise(rng),wash=lowNoise(rng),foam=lowNoise(rng);
    let turn=0;
    for(let i=0;i<y.length;i++){
      const t=i/Hz,go=over(t,.36,2.1)*(1-over(t,2.36,3.02));
      turn+=(5+11*over(t,.4,2.2))/Hz;
      y[i]+=go*(slide(244,29)*3.7*(.72+.4*Math.sin(tau*turn))+rub(1260,330)*.44*(.5+.5*Math.sin(tau*turn+1)));
      const sea=over(t,1.92,2.63)*Math.exp(-Math.max(0,t-2.5)*1.18);
      y[i]+=sea*(wash(910,103)*1.42+foam(5700,870)*.51);
    }
    plunge(rng,y,2.13,1.52,.83);
  },.95,1.05);
  // She fills and goes: timbers giving way, the rush of it, and the air
  // coming up when there is nothing left to see.
  build('founder',2,5.9,(y,k)=>{
    layer(y,impact(rng,1.6,true),0,.7,.71);
    layer(y,take('creakFall'),.11,.68,.62+k*.07);
    for(let i=0;i<6;i++)layer(y,take(i%2?'fracture':'limb'),.2+2.3*rng(),.24+.2*rng(),.53+rng()*.35);
    groan(rng,y,.29,1.82,.77,113+k*8);groan(rng,y,1.42,2.04,.71,94+k*7);groan(rng,y,2.21,1.32,.39,171);
    const rush=lowNoise(rng),foam=lowNoise(rng);
    for(let i=0;i<y.length;i++){
      const t=i/Hz,sea=over(t,.31,2.44)*(1-over(t,2.9,5.6));
      y[i]+=sea*(rush(390+930*over(t,.4,2.6),61)*1.53*(.83+.21*Math.sin(t*5.3+Math.sin(t*3.1)))+foam(4700,730)*.28);
    }
    for(let n=0;n<96;n++){
      const u=rng(),s=samples(1.9+3.6*u**.8),f=117+264*rng(),long=.036+.071*rng();
      const g=(.05+.16*rng())*(1-.6*u);
      for(let i=0;i<samples(long)&&s+i<y.length;i++){
        const t=i/Hz,v=t/long;
        y[s+i]+=g*Math.sin(tau*f*t*(1+.83*v))*Math.sin(Math.PI*v)**1.5;
      }
    }
  },.94,1.05);
  // What is heard on board: the hull working in the swell and a rope taking
  // the strain, and the canvas as it drops and fills.
  build('timbers',6,1.57,y=>{
    groan(rng,y,.02,.61+rng()*.5,.9,131+rng()*83);
    if(rng()<.7)groan(rng,y,.62+rng()*.3,.38+rng()*.36,.57,191+rng()*104);
    if(rng()<.6)layer(y,take('creak'),.3+rng()*.6,.23,.58+rng()*.2);
  },.86,1.13);
  build('canvas',4,1.24,y=>{
    const air=lowNoise(rng),edge=lowNoise(rng),flaps=[];
    for(let at=.012,g=.5+rng()*.2,n=3+Math.floor(rng()*3);n>0;n--){flaps.push([at,g]);at+=.071+rng()*.093;g*=.8+rng()*.4;}
    const full=flaps.at(-1)[0]+.13;
    for(let i=0;i<y.length;i++){
      const t=i/Hz;
      let e=0;
      for(const [at,g] of flaps)if(t>at)e+=g*ease((t-at)/.006)*Math.exp(-(t-at)*31);
      y[i]=e*(air(1720,118)*1.83+edge(6200,1500)*.43);
      if(t>full){const s=t-full;y[i]+=ease(s/.011)*Math.exp(-s*11)*(Math.sin(tau*83*s*(1-.25*s))*.14+air(760,90)*2.1);}
    }
    layer(y,swish(rng,true),.02,.21,1.2);
  },.86,1.16);
}
// Water running along a hull: a loop to be faded in with her way. It slaps
// under the bow about as often as she nods.
export function bowWave(){
  const rng=mulberry32(5077),span=14,lap=Hz,n=span*Hz;
  const y=new Float32Array(2*(n+lap));
  const parts=[0,1].map(()=>({deep:lowNoise(rng),run:lowNoise(rng),hiss:lowNoise(rng)}));
  let power=0;
  for(let i=0;i<n+lap;i++){
    const u=tau*i/n;
    for(let c=0;c<2;c++){
      const p=parts[c],v=u+c*.05;
      const nod=.5+.5*Math.sin(9*v+.8*Math.sin(2*v)+.4*Math.sin(5*v)),slap=nod**3;
      const s=p.deep(265,52)*(1.2+1.1*slap)+p.run(1030+940*slap,247)*(.79+.67*slap)+p.hiss(4300,1310)*(.08+.17*nod*nod);
      p.soft=(p.soft||0)+(s-(p.soft||0))*.41;
      y[2*i+c]=p.soft;power+=p.soft**2;
    }
  }
  const gain=.11/Math.sqrt(power/y.length),out=y.subarray(0,2*n);
  // The tail runs over the start, so that the loop has no seam.
  for(let i=0;i<2*lap;i++){
    const t=Math.PI*.5*i/(2*lap);
    out[i]=out[i]*Math.sin(t)+y[2*n+i]*Math.cos(t);
  }
  for(let i=0;i<out.length;i++)out[i]=Math.max(-.93,Math.min(.93,out[i]*gain));
  return out;
}
