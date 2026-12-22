// Close percussion microphones double as a foley stage. A strike catches
// the edge, transfers weight into the centre and sets the fittings rattling.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mulberry32} from '../../src/noise.js';
import {decode,ease,Hz} from './wave.mjs';

function bank(work){
  const url=name=>fileURLToPath(new URL('Orchestra/'+name,import.meta.url));
  const pcm=decode(url('Contacts.m4a'),join(work,'contacts.wav'),1);
  const {samples,rate}=JSON.parse(readFileSync(url('contacts.json')));
  const clips={};
  for(const {section,start,length} of samples){
    if(start+length>pcm.length||rate!==Hz)throw Error('Mismatched percussion index');
    (clips[section]??=[]).push(Float32Array.from(pcm.subarray(start,start+length),v=>v/32768));
  }
  return clips;
}
export function contacts(work,library,add){
  const drum=bank(work),rng=mulberry32(19283);
  function range(a,b){return a+rng()*(b-a);}
  function record(name,count,duration,rate,make){
    for(let k=0;k<count;k++){
      const y=new Float32Array(Math.round(duration*Hz));
      function hit(key,start,level,pitch,decay,offset=0){
        const kit=drum[key]||library.get(key);
        const src=kit[Math.floor(rng()*kit.length)];
        const at=Math.round(start*Hz),k=Math.exp(-1/(Hz*decay));
        let amp=level;
        for(let i=at,u=offset*Hz;i<y.length&&u<src.length-1;i++,u+=pitch){
          const j=Math.floor(u);
          y[i]+=amp*(src[j]+(src[j+1]-src[j])*(u-j));
          amp*=k;
        }
      }
      function weight(start,pitch,gain,span){
        const at=Math.round(start*Hz);
        const end=Math.min(y.length,at+Math.ceil(span*Hz*6));
        let phase=0,air=0,low=0;
        for(let i=at;i<end;i++){
          const t=(i-at)/Hz;
          phase+=Math.PI*2*pitch*(.74+1.396*Math.exp(-t*96))/Hz;
          air+=(rng()*2-1-air)*.117;
          low+=(air-low)*.006;
          y[i]+=gain*ease(t*687)*Math.exp(-t/span)*
            (.485*Math.sin(phase)+.194*Math.sin(phase*1.772)+(air-low)*1.27);
        }
      }
      make(k,hit,weight);
      // Short reflections from the ground and opposing shield wall.
      const delay=Math.round(range(.022,.042)*Hz),back=Math.round(range(.051,.083)*Hz);
      let peak=0,lp=0;
      for(let i=0;i<y.length;i++){
        if(i>=delay)lp+=(y[i-delay]-lp)*.283;
        const x=y[i]+lp*.15-(i<back?0:y[i-back]*.074);
        y[i]=Math.tanh(x*1.67)*ease((y.length-i)/(.046*Hz))*ease(i/27);
        peak=Math.max(peak,Math.abs(y[i]));
      }
      for(let i=0;i<y.length;i++)y[i]*=.845/peak;
      add(name,y,rate);
    }
  }
  record('parry',8,1.06,[.87,1.115],(k,hit,weight)=>{
    weight(.004,range(97,154),.78,.048);
    hit('snap',0,.42,range(.523,.817),.147);
    hit('iron',.004,.842,range(.566,.93),range(.17,.396));
    hit('shield',.011,.517,range(.426,.633),.169);
    if(k%3)hit('scrape',.021,.249,range(.488,1.06),.121,range(.004,.081));
    hit('chain',range(.012,.058),.246,range(.689,.873),.148);
    if(k%2)hit('iron',range(.041,.083),.219,range(.73,1.34),.115);
  });
  record('buckler',6,.74,[.844,1.138],(k,hit,weight)=>{
    weight(.001,range(81,143),.889,.059);
    hit('bark',0,.549,range(.265,.496),.068);
    hit('snap',.005,.7,range(.355,.673),.188);
    hit('wood',.015,.39,range(.288,.523),.121);
    hit(k%3?'chain':'crank',range(.024,.06),.339,range(.42,.78),.127);
    if(k%2)hit('shield',.009,.206,range(.29,.47),.08);
  });
  record('mail',8,.683,[.861,1.12],(k,hit,weight)=>{
    weight(.001,range(71,121),1.03,.065);
    hit('thunk',.009,.353,range(.641,.973),.126);
    hit('snap',0,.79,range(.368,.721),.124);
    hit('shield',.004,.514,range(.32,.66),.11);
    if(k%2)hit('iron',.016,.284,range(.47,.63),.119);
    hit('chain',.007,.47,range(.329,.742),.157);
  });
  record('strike',6,.55,[.876,1.088],(k,hit,weight)=>{
    weight(.003,range(78,145),.84,.049);
    hit('snap',.002,.621,range(.24,.607),.118);
    hit('thunk',.001,.374,range(.672,1.183),.083);
    hit('grit',.009,.239,range(.391,.767),.116,.028);
    if(k%3)hit('bark',.016,.344,range(.319,.587),.094);
  });
  for(const key of ['tread','march','canter']){
    const horse=key==='canter',soldier=key==='march';
    record(key,7,.48,[.917,1.132],(k,hit,weight)=>{
      const tilt=range(.814,1.158),base=horse?86:soldier?128:166;
      weight(0,base*tilt,horse?.665:soldier?.512:.272,.026);
      hit(horse?'hoof':'step',0,.487,tilt,.134);
      hit('grit',.002,soldier?.342:.471,range(.213,.486),.127,range(.031,.114));
      hit('snap',0,horse?.409:.142,range(.236,.375),.032);
      if(horse){
        hit('wood',.005,.441,range(.288,.4),.057);
        const rear=range(.069,.124);
        weight(rear,113*tilt,.361,.032);
        hit('bark',rear,.291,.422*tilt,.062);
      }
      if(horse||soldier){
        if(k%3)hit('chain',range(.003,.038),.257,range(.435,.936),.119);
        if(k%2)hit('jingle',.008,.107,range(.354,.658),.066,.026);
      }
    });
  }
  record('winch',4,.912,[.872,1.016],(k,hit,weight)=>{
    hit('creak',0,.291,.811,.388);
    for(let i=0;i<4;i++){
      const at=i*.141+range(0,.013);
      hit('crank',at,.381,range(.397,.458),.067);
      hit('wood',at,.427,range(.31,.336),.047);
      weight(at+.011,146,.356,.031);
    }
  });
  record('smith',5,1.14,[.94,1.083],(k,hit,weight)=>{
    hit('iron',0,.75,range(.875,1.048),.39);
    hit('anvil',.007,.272,.912,.334);
    weight(0,114,.621,.053);
    if(k%3)hit('iron',.143,.197,1.047,.21);
  });
}
