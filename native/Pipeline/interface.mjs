// Package the game's own markup, textures and event handlers into the player.
// Only UI is hosted in the transparent local AppKit view. Unity draws the map.
import {VILLAGER_KINDS} from '../../src/people.js';
import {rolldown} from 'rolldown';
import {catalogue} from './register.mjs';
import {readdirSync,readFileSync,writeFileSync,mkdirSync,copyFileSync,cpSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
// Offer only animations and alternate liveries present in this bake.
const baked='native/Assets/Resources/Baked/';
const register=await catalogue();
const appearances=['dragon','egg','hatchling',...readdirSync(baked)
  .filter(f=>/^foe_.*\.bytes$/.test(f)).map(f=>f.slice(4,-6))];
const actions=Object.fromEntries([...VILLAGER_KINDS,'horse'].map(k=>{
  const m=readFileSync(baked+'folk_'+k+'0.bytes');
  const {clips}=JSON.parse(m.toString('utf8',4,4+m.readUInt32LE(0)));
  return [k,clips.map(c=>c.name)];
}));
const out='native/Assets/StreamingAssets/Interface';
mkdirSync(out,{recursive:true});
const scans={};
for(const id of ['rough_wood','rock_boulder_dry'])for(const map of ['diff','nor_gl']){
  const file=id+'_'+map+'_1k.jpg';
  scans[file]='data:image/jpeg;base64,'+readFileSync('public/textures/'+file).toString('base64');
}
copyFileSync('public/emblem.svg',out+'/emblem.svg');
cpSync('native/Assets/Resources/Baked/Icons',out+'/Icons',{recursive:true,filter:f=>!f.endsWith('.meta')});
const css=['src/ui-theme.css','src/style.css','src/campaign.css','src/battle.css','native/Interface/controls.css']
  .map(f=>readFileSync(f,'utf8').replace(/@import [^;]+;/g,'')).join('\n');
writeFileSync(out+'/skin.css',css);
const body=readFileSync('index.html','utf8').split('<canvas id="game"')[1].split('<script')[0];
writeFileSync(out+'/index.html',`<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:">
<link rel="stylesheet" href="skin.css"></head><body><canvas id="game"${body}
<div id="lens" class="panel">
<button id="out" class="btn-stone" title="Zoom out (−)">−</button>
<input id="zoom" aria-label="Map zoom" title="Zoom · pinch or scroll with two fingers" type="range" min="0" max="100" step=".1">
<button id="in" class="btn-stone" title="Zoom in (+)">+</button>
<button id="home" class="btn-stone" title="Restore map camera (Home)">⌂</button>
</div><script src="hud.js"></script></body></html>`);
const bundle=await rolldown({input:'native/Interface/controller.js',plugins:[{
  name:'native-ui',
  resolveId(id){
    if(id==='./icons.js')return resolve('native/Interface/icons.js');
    if(id.endsWith('.css')||id==='./loading.js')return '\0loading';
  },
  load(id){if(id==='\0loading')return 'export const loadingNow=()=>false;';},
  transform(code,id){
    code=code.replaceAll('import.meta.env.BASE_URL','"./"');
    if(id.endsWith('/src/cursors.js'))return code+'\nexport const HOTSPOTS=Object.fromEntries(CURSORS.map(k=>[k,KINDS[k].hot]));';
    if(id.endsWith('/native/Interface/controller.js'))return 'const PERFORMANCES='+JSON.stringify(actions)+
      ',COLOURS='+JSON.stringify(appearances)+',REGISTER='+JSON.stringify(register)+';\n'+code;
    if(id.endsWith('/src/ui-relief.js'))return 'const embedded='+JSON.stringify(scans)+';\n'+code.replace('im.src = BASE + name;', 'im.src = embedded[name];');
    if(id.endsWith('/src/ui.js')){
      return code.replace('onGraphicsAuto, audio })','onGraphicsAuto, audio, signal })')
        .replace("window.addEventListener('resize', () => fitStock(true));","window.addEventListener('resize', () => fitStock(true),{signal});")
        .replace('pressing = false; }, true);','pressing = false; }, {capture:true,signal});');
    }
    if(id.endsWith('/src/campaign.js')){
      // Pass the latched mission milestones already evaluated by the game.
      const token='const state = (g) => goalState(world, g);';
      if(!code.includes(token))throw Error('Campaign interface changed');
      // The same WebKit document outlives each campaign view. Tie its Escape
      // listener to that view so it can't keep a discarded sign and world.
      return code.replace(token,'const state = (g) => world.goals[level.goals.indexOf(g)];')
        .replace('initCampaign({ world,','initCampaign({ signal, world,')
        .replace('front.inert) page(false); });','front.inert) page(false); }, {signal});');
    }
    if(id.endsWith('/src/battle-ui.js')){
      // Route card and formation actions to the same controller as map clicks.
      return code.replace('cards.set(s.id,','b.dataset.squad=s.id; cards.set(s.id,')
        .replace('get linking() { return linking; }','get linking() { return linking; }, set linking(v){linking=v;}');
    }
    return code;
  }
}]});
await bundle.write({format:'iife',file:out+'/hud.js'});
await bundle.close();
