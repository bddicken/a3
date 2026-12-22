import {musicians,Performance} from './orchestra.mjs';
import {bars,notes} from './songbook.mjs';

// All the variations breathe together at 96 dotted beats per minute.
// Slightly linger on beat one, push the return and open up the cadences.
const pulse=1.25/6;
export const length=bars.length*6*pulse;
const grid=[0,1.048,1.985,3,4.031,4.994,6];
function time(q){
  const b=Math.floor(q/6),a=q-6*b,i=Math.floor(a);
  return pulse*(b*6+grid[i]+(grid[i+1]-grid[i])*(a-i));
}
const range=(m,a,b)=>m<a?m+12*Math.ceil((a-m)/12):m>b?m-12*Math.ceil((m-b)/12):m;
const rooms={green:.302,strait:.354,midnight:.487,battle:.319};
const levels={green:.14,strait:.141,midnight:.104,battle:.159};
// Leave space for field sounds. Save the full ensemble for new ground,
// the chase through the strait and the last return of the song.
const expression={
  green:   [1,.92,.97,.863,.78,.662,.865,1.07,.793,.904,.882,.79,.729,.93,1.08,.671],
  strait:  [.98,1.04,.9,.81,.93,.614,.814,.998,.93,.984,1.1,.689,.86,.943,1.081,.663],
  midnight:[.761,.841,.667,.749,.851,.716,.793,.856,.821,.98,1.094,.82,.683,.8,.885,.701],
  battle:  [1,.968,.707,.893,.918,.736,.954,.947,.915,1.017,1.051,.691,.831,.95,1.089,.729]
};
const stressed=t=>t===0?1.08:t===3?1:t%1?.831:.897;
const always=new Set(['drum','kick','shaker','skin','snare','press','tambour','jangle','tremolo','clap','boom','crash','clash']);

function players(perf,bar,number,mood){
  const origin=6*number;
  const {i,section,name,chord}=bar;
  const [root,third,fifth]=chord,low=range(root,36,47);
  const phrase=expression[mood][section];
  const breathe=[.953,.918,.874,.806,.951,.977,1.068,.842][i];
  const dynamics=phrase*(i===7&&name==='home'?.721:1);
  function play(part,t,m,d,amount,pan=0,cents=0){
    const a=time(origin+t),b=time(origin+t+d);
    perf.play(part,a,m,b-a,amount*dynamics*stressed(t)*(always.has(part)?1:breathe),pan,cents*.01);
  }
  function hit(part,t,g,d=.9,tune=0,pan=0){play(part,t,0,d,g,pan,tune);}
  function line(part,events,g,octave=0,gate=.891,delay=0,pan=0){
    for(const [t,n,len] of events){
      const m=n+12*octave;
      // The bow changes on the up-beat. The piper needs a small breath
      // before an answering phrase. The final note carries into the room.
      const rest=t+len===6&&i%2&&len>1?.27:0;
      const d=Math.max(.28,len*(len>=3?Math.min(1,gate+.067):gate)-rest);
      // One quick cut on the pipe. The top finger opens briefly just
      // before the note, as in a jig, without displacing the downbeat.
      if((part==='recorder'||part==='pipe')&&mood==='green'&&
        len>=2&&(i===0&&t===3||i===4&&t===0||i===3&&t===3)){
        play(part,t+delay-.241,m+2,.181,g*.573,pan);
      }
      play(part,t+delay,m,d,g*(len===.5?.82:1),pan);
    }
  }
  function broken(part,order,g,octave=0,decay=1.17){
    const strings=[root,fifth,root+12,third+12,fifth+12,root+24].map(n=>n+12*octave);
    for(const [t,k] of order.entries()){
      if(k<0)continue;
      play(part,t,strings[k],decay,g*(t===0||t===3?1:.737));
    }
  }
  function stroke(t,g,up=false){
    const strings=[root+12,third+12,fifth+12];
    if(up)strings.reverse();
    for(const [j,m] of strings.entries())play('lute',t+j*.046,m,up?.49:.711,g*(j===1?.75:1),up?.23:0,j*2.7-3);
  }
  function ground(g,short=false){
    const bass=range(low,30,41);
    play(short?'bow':'pizz',0,root,short?1.07:1.83,g);
    play(short?'bow':'pizz',3,range(fifth,42,56),short?.88:1.53,g*.873);
    play('bass',0,bass,2.1,g*.731);
    if(i%2===0)play('bass',3,range(fifth,30,41),1.53,g*.481);
  }
  function choir(g,swell=false){
    play('cello',0,low,5.62,g*.954);
    play('viola',.04,range(third,52,63),5.72,g*.707);
    play('cantabile',.096,range(fifth,60,71),5.53,g*.528);
    if(swell)play('cantabile',2.897,range(root,64,75),2.89,g*.566);
  }
  function bowing(g,octave=0){
    const v=[root,third,fifth];
    const rhythm=i%2?[0,-1,2,1,2,0]:[0,2,1,0,-1,2];
    for(const [t,k] of rhythm.entries())if(k>=0){
      play('spiccato',t,range(v[k],58,69)+octave*12,.688,g*(t===3||t===0?1:.78));
    }
  }
  function dance(g,feet=false){
    if(i%4===3){hit('skin',4,g*.45);hit('drum',5,g*.61,.84,141);}
    hit('drum',0,g,1.2,-214);
    hit('skin',2,g*.456,.647,63);hit('drum',3,g*.76,1.17,47);
    if(i%2===0)hit('skin',5,g*.46,.694,-19);
    hit('jangle',3,g*.488,.847);
    for(let t=0;t<6;t++)hit('shaker',t,g*(t%3?.167:.296),.857,t%2?14:-123);
    if(feet){
      for(let j=0;j<3;j++)hit('clap',3+.077*j,g*.311,.9,(j-1)*227,(j-1)*.51);
      hit('tambour',0,g*.384,1.1);
    }
  }
  function rolling(g){
    hit('kick',0,g*1.046,2.41,-17);
    hit('drum',0,g*.753,1.23,-348);
    hit('snare',3,g*.751,1.354,-143);
    hit('skin',5,g*.453,.9);
    if(i%2===0){
      hit('drum',2,g*.694,1.17,61);
      hit('kick',3,g*.616,1.53,-65);
      hit('snare',4.5,g*.262,.73,-126);
    }else{
      hit('snare',1.56,g*.397,.73,-82);
      hit('drum',2.04,g*.425,.87,-22);
      hit('drum',4,g*.671,1.16,-63);
    }
    if(i===0||i===4)hit('boom',0,g*.671,4);
    if(i===3||i===7){
      for(let j=0;j<5;j++)hit('press',3.5+j*.5,g*(.301+.084*j),.71,j*9-52);
      hit('kick',5,g*.691,1.26,-113);
    }
    if(!i)hit('clash',0,g*.537,5.3,-53);
    if(i===0||i===4)hit('tambour',3,g*.448);
    if(i%2===1)hit('tambour',5,g*.293,.924);
    if(i===7)hit('tremolo',3,g*.307,2.72);
  }
  function green(){
    const rest=name==='mist'||name==='home',refrain=name==='acre'||name==='reel';
    const festival=['jig','tavern','crown'].includes(name);
    if(section===0){
      line('horn',bar.banner,.57,-1,.852);
      line('fiddle',bar.melody,.368,0,.867);
      if(i<3)line('bugle',bar.banner,.198,0,.528);
      if(i===0||i===4)hit('crash',0,.234,4,-137);
      if(i>3)bowing(.229);
    }else if(rest){
      line(name==='mist'?'pipe':'flute',bar.moon,.492);
      broken('harp',[0,1,3,2,1,-1],.423,0,2.47);
      if(i<6)choir(.207);
      if(i%2)play('bell',3,range(fifth,77,88),3,.108);
      return;
    }else if(name==='oath'||name==='sea'){
      line('fiddle',bar.banner,.491,0,.9);
      if(i>3)line('flute',bar.melody,.359);
      choir(.285,i>4);
      if(name==='sea')bowing(.218);
    }else{
      const part=section===1||section===13||name==='green'?'recorder':festival?'fiddle':'pipe';
      line(part,bar.melody,part==='fiddle'?.557:.491);
      if(festival||refrain&&i>=4){
        line(part==='fiddle'?'pipe':'fiddle',bar.melody,.318,-1,.724,.064,.182);
        bowing(.192);
      }
      if(i===1||i===5)line('dulcimer',bar.moon,.264,1,.793);
      if(section===8||name==='crown')choir(.216);
    }
    ground(.498,festival);
    broken('lute',i%2?[1,3,2,4,2,3]:[0,2,3,1,4,2],.383,0,1.27);
    if(i%2===0||festival)stroke(3,.217);
    if(festival||name==='pursuit')stroke(5,.171,true);
    if(refrain||name==='sea')play('harp',0,root+12,2.38,.286);
    dance(festival?.617:refrain?.488:.336,festival);
    if(i===7&&section%2)hit('tremolo',3,.163,2.807);
  }
  function midnight(){
    const quiet=section===2||section===5||section===12||section===15;
    const storm=section===9||section===10;
    if(!quiet||i<5)choir(storm?.461:.321,i%4===2||storm);
    const picking=i%2?[0,-1,2,3,-1,-1]:[0,1,-1,2,-1,3];
    if(i<7||!quiet)broken('harp',picking,.49,0,3.24);
    const voice=['flute','pipe','fiddle','pipe'][section%4];
    if(!quiet||i%4<2)line(voice,bar.moon,.396,0,.98);
    else if(i%4===3)play('cello',0,root,5.27,.547);
    if(i===0||i===5)play('dulcimer',i===5?3:0,range(i===5?third:root,71,82),4.87,.191);
    if(i===2&&section%2===0)play('bell',3,range(fifth,79,90),5,.167);
    if(quiet)return;
    if(section%3===1&&i>=4)line('cello',bar.banner,.298,-1,.894);
    if(section%3===0&&i===7)hit('crash',3,.147,6,-619);
    if(storm){
      hit('drum',0,.326,2.19,-637);hit('skin',4,.136,1.36,-517);
      if(i===3||i===7)hit('boom',3,.219,3.45,-233);
      if(i>3)line('horn',bar.moon,.303,-1,.939,.097);
    }
  }
  function strait(){
    const pull=section===5||section===11||section===15;
    const lift=name==='watch'||section===1||name==='oath'||name==='crown';
    const crew=name==='tavern'||name==='jig'||name==='green';
    if(pull){
      broken('harp',[0,1,2,3,4,-1],.456,0,2.483);
      line('cello',bar.banner,.622,-1,.93);
      if(i%4===1||i>=5)line('flute',bar.moon,.373);
      if(i%4<2)play('cantabile',0,range(third,59,70),5.74,.264);
      return;
    }
    line(crew?'fiddle':'horn',bar.banner,crew?.573:.641,crew?0:-1,.871);
    if(lift||i>=4&&i<7)line('trumpet',bar.banner,.336,0,.769,.055);
    if(i===0||i===4)hit('crash',0,lift?.299:.217,4.8,-106);
    if(crew)line('pipe',bar.melody,.444,-1,.764);
    if(lift||!crew&&i>=4)choir(.391,true);
    if(i%2===0)play('dulcimer',5,range(fifth,68,79),1.75,.223);
    if(!crew&&i<4)line('fiddle',bar.melody,.354,0,.916);
    ground(.612,!crew);
    bowing(crew?.237:.351);
    stroke(3,.272);stroke(5,.193,true);
    dance(.52,crew);
    if(lift){
      hit('kick',0,.451,2.3,-131);
      if(i%2)hit('snare',3,.314,1.52,-255);
    }
    if(i===7)hit('tremolo',2,.229,3.68);
  }
  function battle(){
    const circle=section===2||section===5||section===11||section===15;
    const blaze=name==='crown'||name==='pursuit'||name==='watch'||name==='oath';
    if(circle){
      line('horn',bar.moon,.603,-1,.812);
      play('cello',0,low,5.615,.452);
      if(i>=4)line('trumpet',bar.banner,.322,0,.753);
      rolling(i<4?.436:.709);
    }else{
      line('trumpet',bar.banner,.522,0,.823);
      line('horn',bar.banner,.564,-1,.852,.087);
      if(i<4||blaze)play('brass',0,range(root,31,42),2.694,.487);
      if(blaze||i>3)choir(.342,blaze);
      if(i===1||i===5||i===7){
        play('fanfare',3,root+12,.827,.468);play('fanfare',5,fifth+12,.891,.536);
        play('bugle',5,fifth+12,.9,.319);
      }
      if(blaze||i>3)line('cantabile',bar.moon,.307,1,.81);
      if(blaze||section===1||section===13){
        line('bugle',bar.banner,.327,0,.491,.003);
        if(i%2===0){
          play('spiccato',3,root+24,.721,.338);
          play('spiccato',4.5,third+24,.461,.213);
          play('spiccato',5,fifth+24,.661,.291);
        }
      }
      rolling(blaze?.931:.801);
    }
    // Low strings answer on the second half of each dotted beat.
    for(const t of [0,1.5,2,3,4.5,5]){
      if(circle&&t%1===0&&t%3)continue;
      const accent=t===0||t===3;
      play('bow',t,t%3?root:low,accent?.959:.508,accent?.679:.336);
    }
    if(circle&&i<4)return;
    bowing(.399);
    if(!i||i===4)hit('crash',0,.247,4.618,-182);
  }
  return {green,midnight,strait,battle};
}

// Short cadences take over when play ends. A last major third at the end
// of the Dorian air for a win, and falling open strings after a loss.
function cadence(bank,folder,win){
  const p=new Performance(bank,win?9:10,false,317);
  const stave=win?['D2F A2d','f3 e2c','G2B d2g','a3 gfe','^f6']:['A3 F2E','D4 zA,','C3 E3','^C3 A,3','D6'];
  const changes=win?[[50,53,57],[48,52,55],[43,47,50],[45,49,52],[50,54,57]]:
    [[50,53,57],[46,50,53],[48,52,55],[45,49,52],[50,53,57]];
  const q=win?.202:.237;
  for(const [i,phrase] of stave.entries()){
    const t=.056+6*q*i;
    const [r,h,f]=changes[i];
    for(const [at,m,d] of notes(phrase)){
      p.play(win?'trumpet':'pipe',t+q*at,m,d*q*.916,.524);
      p.play(win?'horn':'cello',t+.032+q*at,m-12,d*q*.946,.615);
    }
    p.play('viola',t,h+12,q*5.941,.423);
    p.play('cello',t,range(r,36,47),q*5.94,.613);
    p.play('cantabile',t+.043,f+12,q*5.74,.39);
    for(const [j,m] of [r,h,f,r+12,f+12].entries())p.play('harp',t+j*.121,m,1.7,.314);
    if(i===0||i===4){
      p.play('boom',t,0,1.71,.578);
      p.play(win?'clash':'crash',t,0,2.26,.36,0,win?0:-5);
    }
    if(win){
      p.play('kick',t,0,1.127,.539);
      if(i<4)p.play('snare',t+q*3,0,.618,.426);
      if(i===3)for(let j=0;j<6;j++)p.play('press',t+q*(3+j*.5),0,.317,.29+j*.064);
    }
  }
  p.write(folder+(win?'triumph':'lament')+'.wav',.153,.417);
}

export function score(folder,work){
  const bank=musicians(work);
  for(const [mood,wet] of Object.entries(rooms)){
    const track=new Performance(bank,length,true);
    for(const [n,bar] of bars.entries())players(track,bar,n,mood)[mood]();
    track.write(folder+'theme-'+mood+'.wav',levels[mood],wet);
  }
  cadence(bank,folder,true);cadence(bank,folder,false);
}
