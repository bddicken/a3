// Written in compound time. Uppercase C is middle C, lowercase c is C5,
// a comma drops an octave, ^ raises and _ lowers. A bare note is a quaver,
// / halves its length and z rests. Every line has eight six-quaver bars.
// The Acre and Reel strains quote the game's tune from tools/audio/synth.js.
export const harmony={
  Dm:[50,53,57],C:[48,52,55],Am:[45,48,52],G:[43,47,50],F:[41,45,48],
  Bb:[46,50,53],Gm:[43,46,50],A:[45,49,52],D:[50,54,57],Em:[52,55,59]
};
const tunes={};
export function notes(voice){
  let t=0;
  const events=[];
  for(const word of voice.replaceAll(' ','').matchAll(/([_^]?)([a-gA-Gz])([,']*)([1-9]?)(\/?)/g)){
    const [,mark,k,shift,beats,half]=word;
    const pitch=60+({C:0,D:2,E:4,F:5,G:7,A:9,B:11,z:0}[k.toUpperCase()]||0)
      +(k.toLowerCase()===k?12:0)+(shift.includes(',')?-12:12)*shift.length+(mark==='_'?-1:mark?1:0);
    const len=(+beats||1)*(half?.5:1);
    if(k!=='z')events.push([t,pitch,len]);
    t+=len;
  }
  if(t!==6)throw Error('Bar has '+t+' quavers in '+voice);
  return events;
}
function strain(name,changes,treble,air,call){
  const chords=changes.split(' '),lines=[treble,air,call].map(s=>s.split('|').map(notes));
  if(chords.length!==8||lines.some(l=>l.length!==8))throw Error('Phrase length '+name);
  tunes[name]=chords.map((key,i)=>{
    if(!harmony[key])throw Error('Unknown harmony '+key);
    const [melody,moon,banner]=lines.map(l=>l[i]);
    return {key,chord:harmony[key],melody,moon,banner};
  });
}
// The summons from the headland. The same rising fourth answers the call
// in the sails, in a lower register at night, and in the final cadence.
strain('watch','Dm Dm C G Dm F A A',
  'A2d d2e|fed A2G|E2G c2B|AGF G2A|F2A d2e|f2e cBA|E2^C A,2E|A3 z2G',
  'A3 D3|z2A F3|G4 E2|D3 B,3|D2F A3|G2F C3|^C2E A3|E4 z2',
  'A2d d2A|F3 z2D|G2c c2G|D3 B2A|d2A FD2|A3 c2A|E3 ^C2E|A4 zA,');
strain('acre','Dm Dm C Am Dm G Dm Dm',
  'd2f a2g|f2e d3|c2e g2f|e3 A3|d2f a2c\'|b2a g3|fga gfe|d5 z',
  'A3 d3|F4 A2|c3 G2E|A4 z2|F2A d3|B4 A2|G2F E2D|D5 z',
  'D2F A2G|F2E D3|C2E G2F|E3 A,3|D2F A2c|B2A G3|FGA GFE|D4 zA,');
strain('reel','F Dm C G Dm C Am Dm',
  'a3 a2c\'|bag a3|g3 g2b|agf g3|f2a g2e|f2d e2c|def edc|d5 z',
  'c4 A2|F3 D2F|G3 c3|B4 G2|A3 F3|E2D C3|E3 C2E|D6',
  'A2c A2F|D3 F2A|G2c G2E|B3 G3|A2F D2F|G4 C2|A2G E2C|D4 z2');
strain('tavern','Dm C G Dm F C Am Dm',
  'z2A/d/ fdA|c2E GEG|B/c/BA G2B|AFD D2E|FGA cA2|GEG c2e|dcB A/c/BA|FD2 D2z',
  'z3 D2F|E3 C3|z2D G3|F3 A3|c3 A2F|E4 G2|A3 E2C|D6',
  'D2A D2A|G3 E2G|B2A G2B|A4 z2|A2A c2A|G2E C2G|A2E C2E|D4 z2');
strain('green','G C G Dm G Em C A',
  'G2B dBd|ecG cBA|B2G GAB|AFD DE/F/G|B2B dga|b2g e2d|c2B cGE|A4 zE',
  'G4 B2|c3 G3|D2G B3|A3 D3|z2G d3|B4 G2|E2G c2G|A4 z2',
  'G2B d2B|G3 E3|D2G B2A|F3 D3|G3 B2d|B3 E2G|c2G E2C|E3 A3');
strain('pursuit','Dm Bb F C Gm Dm A A',
  'dfd AGA|_BAG F2G|AcA f2e|cBA GCE|_B2G d_BG|Adf a2g|e2^c A^ce|a2g e2^c',
  'D4 A2|_B3 F3|A2G F2A|G4 E2|G3 _B2A|F4 D2|E3 ^C3|A,5 z',
  'd3 A2D|F3 _B2c|A2F C2F|E4 zG|G2_B d2G|A3 D2F|E3 ^C2E|A4 zA');
strain('oath','Bb F C Dm Bb Gm A Dm',
  '_B3 d2f|c2A F2A|G2c ege|f3 d2A|_B2d _ba_b|g2f d2_B|A2^c e2f|d4 z2',
  '_B4 F2|A3 C3|E2G c2G|A4 zF|F3 D2F|G3 D3|^C3 E3|D6',
  'F2_B d3|c2A F3|G2c e3|f2e d2A|d2_B F2D|G4 _B2|A3 ^c3|d4 z2');
strain('sea','F C Dm Am F G C C',
  'A2c f2A|GEG e2d|A2d f2d|e4 zc|f2e cAc|d2B GAB|cde geg|c4 zG',
  'A3 c3|G2E C3|D2A F2D|C3 A,3|A4 c2|B3 G3|E2G c3|G5 z',
  'A3 F2A|G3 c2G|F3 D2F|E4 zG|A3 c2A|B3 d2B|c2G cGE|C4 zC');
strain('jig','Dm C Dm G F C G Dm',
  'A/d/f/d/ AFD E|E/G/c/G/ E2C G|DFA d2A|B2G D2E|F/A/c/A/ F2A c|e/d/c/B/ G2E C|DGB dBG|A4 FD',
  'A4 z2|C3 G3|F4 D2|G4 B2|c3 A2F|G4 E2|G2B d3|A4 z2',
  'A2F D3|G2E C3|A2F D2A|B3 G3|c2A F2C|E4 zE|G2B d2G|A3 D3');
strain('mist','Dm Am C G Dm F Em A',
  'z3 D2E|A2G ECE|G3 E2C|D2G B3|A2F D2A|c2A FGA|B2G E2B|A4 z2',
  'z2F A2d|c3 A3|G3 c2e|d4 z2|z2F A2d|c4 A2|B3 E2G|A4 z2',
  'D3 A,3|C3 E3|C3 G,3|B,3 D3|D2F A3|F3 C3|B,2E G3|A4 z2');
strain('crown','G Dm C Am Bb C A D',
  'g2d BGB|afd A2d|c2e g2e|a3 e3|f2d _B2d|ege c2G|A2^c e2a|^f2e d3',
  'B2G D3|F4 A2|c2G E3|A4 z2|_B3 F3|G3 E2C|^C2E A3|^F4 D2',
  'B3 d2B|A2F D2A|G3 c2G|A3 E3|F2_B d2F|G3 c2G|A2^c e2A|d5 z');
strain('home','Dm Dm C G Dm C Am Dm',
  'A2d f2e|d3 A2F|E2G c2B|G3 z3|F2A d2c|G2E z3|E2C A,2E|D4 z2',
  'A3 F3|D5 z|E2G c3|B4 z2|A3 F3|G4 E2|C3 A,3|D5 z',
  'A2d f3|d3 A2F|E2G c3|G4 z2|A2d F3|E2G C3|E2C A,3|D5 z');

export const order=['watch','acre','tavern','reel','green','mist','sea','jig',
  'acre','pursuit','oath','sea','green','reel','crown','home'];
export const bars=order.flatMap((name,section)=>tunes[name].map((v,i)=>({...v,name,section,i})));
