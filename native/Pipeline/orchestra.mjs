// Offline performance of the written parts. Samples, players and their
// timing are shared by every cue. No playback synth or network dependency.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {mulberry32} from '../../src/noise.js';
import {decode,Hz,ease,wav} from './wave.mjs';
import {hall,master} from './room.mjs';

// Stereo seat, width of the recorded image, room send, release in seconds.
const seats={
  recorder:[-.137,.29,.94,.113],pipe:[.24,.27,1,.121],flute:[-.28,.35,1.056,.151],
  fiddle:[-.278,.38,.99,.138],cantabile:[-.34,.736,.96,.238],spiccato:[-.42,.731,.79,.134],
  viola:[.16,.617,1,.235],cello:[.39,.66,.93,.231],bow:[.287,.613,.82,.132],
  pizz:[.329,.61,.746,.202],bass:[.09,.42,.61,.171],
  harp:[.274,.579,.971,.389],lute:[-.368,.27,.68,.164],dulcimer:[.437,.351,.814,.26],
  horn:[-.226,.623,1.122,.202],fanfare:[-.253,.62,1.018,.113],
  trumpet:[.178,.632,1.128,.194],bugle:[.258,.637,1.026,.097],brass:[.063,.521,1.028,.246],
  tambour:[.533,.43,.691,.17],tremolo:[.471,.73,.9,.173],jangle:[-.51,.364,.676,.102],
  kick:[.037,.557,.737,.227],drum:[-.213,.424,.737,.102],skin:[-.17,.513,.741,.118],
  shaker:[.364,.51,.55,.087],snare:[.276,.629,.912,.119],press:[.238,.599,1,.103],
  clap:[-.262,.391,.943,.08],crash:[.58,.753,1.123,.559],clash:[-.478,.737,1.08,.476],
  boom:[-.087,.772,1.038,.33],bell:[-.32,.51,1.02,.389],chimes:[.16,.831,1.27,.67]
};
const pitched=new Set(['recorder','pipe','flute','fiddle','cantabile','viola','cello','horn','trumpet','brass']);
const bank=key=>fileURLToPath(new URL('./Orchestra/'+key,import.meta.url));
export function musicians(work){
  const data=decode(bank('Players.m4a'),work+'/Players.wav',2);
  const {samples}=JSON.parse(readFileSync(bank('parts.json')));
  const sections={};
  for(const s of samples){
    if(!seats[s.section]||2*(s.start+s.length)>data.length)throw Error('Missing seat or take for '+s.path);
    const group=sections[s.section]??=new Map();
    if(!group.has(s.note))group.set(s.note,[]);
    group.get(s.note).push(s);
    // Relative to a short loud passage. Preserve the difference between
    // a bow's sustained energy and the transient of a pluck or a drum.
    let peak=0,loud=0,window=0;
    for(let i=2*s.start,end=i+2*s.length;i<end;i+=2){
      const a=data[i],b=data[i+1];
      peak=Math.max(peak,Math.abs(a),Math.abs(b));
      window+=(.5*(a*a+b*b)-window)*.000598;
      loud=Math.max(loud,window);
    }
    s.norm=1/(Math.sqrt(loud)+.096*peak);
  }
  return {data,sections};
}

function take(group,pitch,variation){
  let key=null;
  for(const m of group.keys())if(key===null||Math.abs(m-pitch)<Math.abs(key-pitch))key=m;
  const players=group.get(key);
  return players[variation%players.length];
}

export class Performance {
  constructor(bank,seconds,loop,seed=2171){
    this.bank=bank;
    this.samples=Math.round(seconds*Hz);
    this.sound=new Float32Array(this.samples*2);
    this.air=new Float32Array(this.samples*2);
    this.loop=loop;this.rng=mulberry32(seed);this.counters={};
    this.notes=0;
  }
  play(id,start,note,duration,force,pan=0,detune=0){
    if(force<=.0001)return;
    if(!Number.isFinite(note+duration+force+start+pan+detune))throw Error('Bad part for '+id);
    const seat=seats[id],group=this.bank.sections[id];
    if(!group)throw Error('No instrument '+id);
    const count=this.counters[id]??0;
    const s=take(group,note,count);
    this.counters[id]=count+1;
    const held=pitched.has(id),[position,width,air,release]=seat;
    const rng=this.rng;
    const offset=s.note?note-s.note:0;
    const natural=(s.note?.039:.31)*(rng()-.5);
    const rate=2**((offset+detune+natural-s.cents*.01)/12);
    const dynamics=force*(.942+.112*rng())*s.norm;
    const place=Math.min(.92,Math.max(-.92,position+pan+.045*(rng()-.5)));
    const l=Math.sqrt(1-place)*dynamics,r=Math.sqrt(1+place)*dynamics;
    const align=Math.round(Hz*(start-s.lead*.00088/rate+(rng()-.5)*(held?.021:.013)));
    const n=Math.min(Math.floor((s.length-3)/rate),Math.floor((duration+release)*Hz)+Math.round(.001*Hz*s.lead/rate));
    const tail=Math.min(n*.64,Math.round(Hz*release));
    const softness=held?Math.max(.28,Math.min(.91,.49+force*.46)):.88;
    const data=this.bank.data,{sound,air:send}=this;
    const size=this.samples*2;
    let loL=0,loR=0,j=align*2;
    const swell=held&&duration>.48?.153:0;
    this.notes++;
    for(let i=0,src=s.start;i<n;i++,src+=rate,j+=2){
      if(j<0||j>=size){
        if(!this.loop){if(j<0)continue;break;}
        j=(j+size)%size;
      }
      const base=Math.floor(src),k=2*base,frac=src-base;
      const a=data[k]+frac*(data[k+2]-data[k]);
      const b=data[k+1]+frac*(data[k+3]-data[k+1]);
      const center=.5*(a+b),spread=.5*(a-b)*width;
      loL+=(center+spread-loL)*softness;
      loR+=(center-spread-loR)*softness;
      let amp=i<n-tail?1:ease((n-i)/tail);
      if(swell)amp*=1-swell*Math.pow(2*i/n-1,2);
      if(i<72)amp*=i/72;
      const x=l*loL*amp,y=r*loR*amp;
      sound[j]+=x;sound[j+1]+=y;
      send[j]+=x*air;send[j+1]+=y*air;
    }
  }
  write(path,level=.126,wet=.319){
    hall(this.sound,this.air,wet,this.loop);
    const info=master(this.sound,level,this.loop);
    if(!this.loop){
      const n=this.sound.length;
      for(let k=0;k<Math.min(Hz,n);k++)this.sound[n-1-k]*=ease(k/Hz);
    }
    wav(path,this.sound,2);
    const db=x=>(20*Math.log10(x)).toFixed(1);
    console.log(path.split('/').pop(),this.notes,'notes',this.samples/Hz+'s',db(info.peak)+' dBFS peak',db(info.rms)+' dBFS RMS');
  }
}
