// An independent noise source for each recording pass. No game RNG or
// simulation timing is used to vary the pitch, the rattle or the room.
import {mulberry32} from '../../src/noise.js';
import {Hz,ease} from './wave.mjs';

const tau=2*Math.PI;
const alpha=hz=>1-Math.exp(-tau*hz/Hz);
const fade=(t,n)=>ease(t/n);
const samples=t=>Math.round(Hz*t);
export function layer(y,x,at,volume,pitch=1){
  const off=samples(at);
  for(let i=Math.max(0,-off),u=i*pitch;i+off<y.length&&u<x.length-1;i++,u+=pitch){
    const j=Math.floor(u);
    y[i+off]+=volume*(x[j]+(x[j+1]-x[j])*(u-j));
  }
}
export function finish(y,peak=.85){
  let high=0;
  for(let i=0;i<y.length;i++){
    y[i]=Math.tanh(y[i])*fade(y.length-i,.041*Hz)*fade(i,.001*Hz);
    high=Math.max(Math.abs(y[i]),high);
  }
  for(let i=0;i<y.length;i++)y[i]*=peak/high;
  return y;
}
export function lowNoise(rng){
  let a=0,b=0;
  return (freq,rumble)=>{
    a+=((2*rng()-1)-a)*alpha(freq);
    b+=(a-b)*alpha(rumble);
    return a-b;
  };
}
export function swish(rng,large){
  const dur=large?.797:.35,air=lowNoise(rng),edge=lowNoise(rng),low=lowNoise(rng);
  const y=new Float32Array(samples(dur));
  let angle=0;
  const tune=large?135:450+rng()*271;
  for(let i=0;i<y.length;i++){
    const u=i/y.length;
    const h=Math.exp(-((u-.318)**2)*(u<.318?76:18));
    const center=tune*(1.6-u*.98);
    angle+=tau*center/Hz;
    y[i]=h*(air(center*3.81,center*.4)*1.311+Math.sin(angle)*.041)+
      edge(9410,1889)*h*h*.274+Math.exp(-u*8)*low(560,53)*.44;
  }
  return y;
}
export function impact(rng,size,brittle=false){
  const dur=size>1?1.37:.77;
  const y=new Float32Array(samples(dur));
  const air=lowNoise(rng);
  const pitch=(size>1?64:114)*(1+rng()*.221);
  let ph=0;
  for(let j=0;j<y.length;j++){
    const t=j/Hz;
    ph+=tau*pitch*(.76+.723*Math.exp(-t*41))/Hz;
    y[j]=(.52*Math.sin(ph)+.19*Math.sin(1.86*ph+.258)+.082*Math.sin(5.57*ph))*Math.exp(-t*14/size)
      +air(1325/(t*8+1),64)*1.89*Math.exp(-t*5.46/size);
  }
  for(let k=0;k<27;k++){
    const s=Math.floor(y.length*rng()**2*.847);
    const f=(brittle?373:188)*(1+4*rng());
    const gain=(.041+.141*rng())*(1-s/y.length);
    for(let i=0;i<.078*Hz&&i+s<y.length;i++){
      const t=i/Hz;
      y[i+s]+=gain*(Math.sin(f*t*tau)+.34*Math.sin(f*t*tau*2.796)+.752*(rng()-.5))*Math.exp(-t*94);
    }
  }
  return y;
}
function blaze(rng,blast){
  const y=new Float32Array(samples(blast?2.13:1.91));
  const low=lowNoise(rng),high=lowNoise(rng);
  for(let i=0;i<y.length;i++){
    const t=i/Hz;
    const wind=blast?Math.exp(-t*2.818):.37*fade(t,.19)*fade(y.length-i,.413*Hz)*(.868+Math.sin(t*17.31)*.091);
    y[i]=wind*(low(265,26)*3.79+high(1432,366)*.386);
    if(blast)y[i]+=Math.sin(tau*(34*t+1.848*(1-Math.exp(-28*t))))*Math.exp(-7.16*t)*.748;
  }
  for(let k=0;k<84;k++){
    const start=Math.floor((blast?rng()**1.91:rng())*y.length*.97),f=620+rng()*3206;
    const level=.421*rng()**2*(blast?1-start/y.length:.594);
    for(let j=0;j<1560&&start+j<y.length;j++){
      const t=j/Hz;
      y[start+j]+=level*(rng()-.5+.391*Math.sin(f*tau*t))*Math.exp(-247*t);
    }
  }
  return y;
}
export function effects(library,add){
  const rng=mulberry32(9715);
  const take=k=>{
    const a=library.get(k);
    return a[Math.floor(rng()*a.length)];
  };
  function build(name,n,make,min=.925,max=1.079){
    for(let i=0;i<n;i++)add(name,finish(make(i)),[min,max]);
  }
  function mixed(name,under,over,when,gain){
    build(name,3,()=>{
      const a=take(under),b=take(over);
      const y=new Float32Array(Math.ceil(Math.max(a.length*1.42,b.length*1.24+when*Hz)));
      layer(y,a,0,.814,.78+rng()*.181);
      layer(y,b,when,.74*gain,.86+rng()*.193);
      return y;
    });
  }
  build('swing',5,()=>swish(rng,false),.82,1.19);
  build('stone',4,()=>{
    const y=impact(rng,1.14,false);
    layer(y,take('boulder'),.034,.421,1.296);
    return y;
  });
  build('fracture',3,()=>{
    const y=impact(rng,.724,true);
    layer(y,take('limb'),.01,.713,.77);layer(y,take('limb'),.082,.46,1.46);
    return y;
  });
  build('blast',3,()=>blaze(rng,true),.873,1.084);
  build('fire',3,()=>blaze(rng,false),.775,1.024);
  mixed('fall','thunk','dig',.167,.752);
  mixed('axe','chop','limb',.042,.614);
  mixed('earth','dig','step',.082,.437);
  mixed('knock','hammer','thunk',.049,.232);
  mixed('ram','stone','fracture',.059,.899);
  mixed('bolt','crossbow','swing',.013,.431);
  build('skirmish',3,()=>{
    const y=new Float32Array(samples(1.81));layer(y,swish(rng,true),0,.429);
    for(let n=0;n<8;n++)layer(y,take(n%2?'voice.charge':'voice.charge.deep'),.438*rng(),.284,.86+rng()*.436);
    return y;
  });
  // The same villagers, heard in little knots of conversation outside the
  // inn. Break up the short vowel pairs with overlapping chuckles and a toast.
  build('toast',4,()=>{
    const y=new Float32Array(samples(2.97));
    layer(y,take('voice.say.deep'),.009,.66,.91+rng()*.32);
    layer(y,take('chatter'),.261,.371,.94+rng()*.31);
    layer(y,take('voice.hm'),.443,.438,1.013+rng()*.337);
    for(let i=0;i<4;i++){
      const timing=.961+rng()*.379,rate=.88+rng()*.392;
      for(let j=0;j<3;j++){
        layer(y,take('voice.hup'),timing+j*.148,.354-j*.064,rate*(1.23-j*.088));
      }
    }
    layer(y,take('coin'),1.661,.289,.753);
    layer(y,take('drop'),1.741,.366,1.244);
    layer(y,take('chatter'),1.728,.347,1.16);
    return y;
  });
  build('haggling',5,()=>{
    const y=new Float32Array(samples(3.25));
    for(let i=0;i<8;i++)layer(y,take('chatter'),2.16*rng(),.15+rng()*.134,.768+rng()*.397);
    layer(y,take('voice.heave.deep'),.117,.47,.997);
    layer(y,take('voice.yes'),.67,.338,1.129);
    layer(y,take('coin'),1.18+rng()*.343,.184,1.053);
    layer(y,take('voice.say'),1.44+rng()*.486,.291,1.09);
    return y;
  });
  build('cheers',3,()=>{
    const y=new Float32Array(samples(2.63));
    for(let n=0;n<16;n++){
      layer(y,take(n%2?'voice.cheer':'voice.cheer.deep'),rng()*.421,.274,.768+rng()*.539);
      if(n%3===0)layer(y,take('voice.hup'),.789+rng()*.46,.115,.84+rng()*.424);
    }
    return y;
  },.96,1.054);
  // A low draw of steel under the short, dry snaps of individual stems.
  // The binder and seed bag use the same little frictions without the edge.
  for(const key of ['reap','chaff']){
    const cutting=key==='reap';
    build(key,4,()=>{
      const y=new Float32Array(samples(cutting?.618:.486));
      const air=lowNoise(rng);
      if(cutting){
        layer(y,swish(rng,false),-.038,.512,.82+rng()*.24);
        layer(y,take('scythe'),.023,.237,.83+rng()*.337);
      }
      for(let i=0;i<y.length;i++){
        const t=i/Hz;
        const body=fade(t,.106)*Math.exp(-t*6.3);
        y[i]+=air(4803,724)*body*.456;
        if(cutting)y[i]+=.029*Math.sin(tau*t*(2278-355*t))*body;
      }
      for(let i=0;i<86;i++){
        const off=samples(.03+.39*rng()**2),tone=628+3775*rng();
        const amp=.033+.127*rng(),end=Math.min(y.length-off,samples(.031));
        for(let n=0;n<end;n++){
          const t=n/Hz;
          y[off+n]+=amp*Math.exp(-t*305)*(.61*(rng()-.5)+.29*Math.sin(tau*t*tone));
        }
      }
      return y;
    },.886,1.147);
  }
}

// Wind in the crowns and a shelving beach. A moving bank of low filters
// gives each long swell a delayed hiss on the opposite side of the bay.
export function weather(shore){
  const rng=mulberry32(shore?711:117);
  const span=shore?31:37,n=span*Hz;
  const y=new Float32Array(n*2);
  const slow=alpha(139),floor=alpha(39);
  const waves=[0,1].map(()=>({a:0,b:0,c:0,d:0,s:0}));
  let shared=0,power=0;
  for(let i=-Hz;i<n;i++){
    const u=tau*i/n;
    shared+=(rng()*2-1-shared)*slow;
    for(let c=0;c<2;c++){
      const p=waves[c];
      const t=u+(c?.073:0);
      let swell=shore?.5+.31*Math.sin(6*t+.67*Math.sin(2*t))+.118*Math.sin(4*t)+.061*Math.sin(11*t)
        :.472+.233*Math.sin(t*3)+.131*Math.sin(t*7+1)+.068*Math.sin(t*13+1)+.029*Math.sin(t*31+13*c);
      const r=rng()*2-1;
      p.a+=(r-p.a)*slow;
      p.b+=(p.a+shared*.533-p.b)*floor;
      p.c+=(r-p.c)*alpha(shore?2153+6706*swell:163+2425*swell*swell);
      p.d+=(p.c-p.d)*alpha(shore?733:351);
      p.s+=(p.a-p.s)*.108;
      const water=shore?.167+.693*swell*swell:.31+.421*swell;
      const out=(p.s+.533*shared-p.b)*water+(p.c-p.d)*swell*(shore?.158:.05);
      if(i<0)continue;
      y[i*2+c]=out;power+=out*out;
    }
  }
  const gain=.089/Math.sqrt(power/y.length);
  const shift=Hz;
  // The beginning of the first second also forms the post-roll.
  for(let i=0;i<2*shift;i++){
    const t=i/(2*shift)*Math.PI*.5;
    const j=y.length-2*shift+i;
    y[j]=y[j]*Math.cos(t)+y[i]*Math.sin(t);
  }
  for(let i=0;i<y.length;i++)y[i]=Math.min(.91,Math.max(-.91,y[i]*gain));
  return y.subarray(2*shift);
}
