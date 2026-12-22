// Package the game's own markup, textures and event handlers into the player.
// Only UI is hosted in the transparent local AppKit view. Unity draws the map.
import {VILLAGER_KINDS} from '../../src/people.js';
import {rolldown} from 'rolldown';
import {execFileSync} from 'node:child_process';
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
// Only the copy bundled into the player changes. Keep the shared formatters
// for figures, cargo manifests, targets and reasons a command is unavailable.
function captions(code,phrases){
  for(const [original,short] of Object.entries(phrases))code=code.replaceAll(original,short);
  return code;
}
const scans={};
for(const id of ['rough_wood','rock_boulder_dry'])for(const map of ['diff','nor_gl']){
  const file=id+'_'+map+'_1k.jpg';
  scans[file]='data:image/jpeg;base64,'+readFileSync('public/textures/'+file).toString('base64');
}
// WebKit uses the vectors. Refresh the Dock and editor artwork here too,
// since a player-only build skips the model thumbnail bake.
const icons=baked+'Icons/';
for(const [svg,png] of [['emblem','crest'],['wordmark','wordmark']]){
  copyFileSync('public/'+svg+'.svg',out+'/'+svg+'.svg');
  execFileSync('sips',['-s','format','png','-Z','1024','public/'+svg+'.svg','--out',icons+png+'.png']);
}
cpSync(icons,out+'/Icons',{recursive:true,filter:f=>!f.endsWith('.meta')});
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
      code=captions(code,{
        'Takes up a road, planned or paved. The stone set down for a planned one comes back.':'Only unbuilt roads refund stone.',
        'Drag across the ground to plan it':'Drag to plan',
        'Click a road, or drag along it, to take it up':'Click or drag to remove',
        'Drag from one end of the run to the other: straight, or slantwise':'Drag straight or diagonally',
        'drag to pull wall down':'drag to remove',
        'Close by the sea, with deep water for its jetty and its slipway':'Place on a deep-water shore',
        'On open ground, or set into a wall of yours that is already there':'On open ground or in your wall',
        'All supplies ready':'Supplies ready',
        'Call it off':'Cancel',
        'Dismiss one <small>of ':'Dismiss <small>1 of ',
        'Its guns reach':'Gun range',
        'Its archers reach':'Archer range',
        'Soldiers mend faster within':'Healing range',
        'Behind closed walls: dues come in twice as fast':'Enclosed · Double dues',
        'Not walled in: close a ring of walls round it to double its dues':'Enclose with walls to double dues',
      });
      return code.replace('onGraphicsAuto, audio })','onGraphicsAuto, audio, signal, buildingTip, inspectBuilding })')
        .replace('${d.desc}${d.seam','${buildingTip(key,d)}${d.seam')
        // The stores share the top edge with the four live population
        // counters. Measure them after those counters have their final width.
        .replace(/( +paintStock\(\);)\n( +paintCosts\(\);[\s\S]*?popHtml = pop;)/,'$2\n$1')
        .replace('el.innerHTML = html;', 'el.innerHTML = html; inspectBuilding(el,b);')
        .replace('b.onmouseenter = () => showTip(hover);','b.onfocus = b.onmouseenter = () => showTip(hover);')
        .replace('b.onmouseleave = showToolTip;', 'b.onblur = b.onmouseleave = showToolTip;')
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
        .replace('initCampaign({ world,','initCampaign({ signal, briefing, world,')
        .replace("text: level.brief, kind: 'brief'","text: briefing || level.brief, kind: 'brief'")
        .replace("kind === 'brief' ? 14000", "kind === 'brief' ? 8000")
        .replace('front.inert) page(false); });','front.inert) page(false); }, {signal});');
    }
    if(id.endsWith('/src/battle-ui.js')){
      code=captions(code,{
        'Click a squad, then click where to send it':'Select a squad, then a destination',
        'Auto-battle: the computer commands both armies':'Both armies on auto',
        '<b>Click</b> to march / attack<br><em><b>Shift-click</b> to multi-select</em>':'March or attack · <b>Shift-click</b> to add',
        'Guns bear to either side, not ahead':'Guns fire sideways',
        'Click</b> the sea to sail, or a <b>quay</b> for its goods':'Click</b> water to sail or a <b>quay</b> to load',
        'Click</b> the shore to land them there':'Click</b> shore to land',
        'Click</b> the shipyard to land it, or the sea to sail':'Click</b> shipyard to unload or sea to sail',
        'To take soldiers: choose them, then click her':'Select troops, then the cog to board',
        'To and fro, until she is told otherwise':'Repeats until reassigned',
        'She lies by the yard until she is put right':'Wait at the shipyard until repaired',
        'With her guns, from the water':'Fire from the water',
        'How many of the wounds they can take are still untaken':'Health remaining',
        'How much of the hull is still sound':'Hull strength',
        'Put everybody ashore at the nearest beach':'Land troops on the nearest beach',
        'Sail home to the shipyard and be put right':'Return to the shipyard for repairs',
        'There is no shipyard to make for':'No shipyard',
        'There is nobody aboard':'No troops aboard',
        'Send one soldier home: the arms go back to the store':'Send one home and recover their arms',
      });
      // The cursor already marks the target. Keep just the order verb and
      // any target details, before WebKit measures the tag at the screen edge.
      code=code.replace(/Click to ([a-z])([a-z]*)(?: here)?/g,(_,first,rest)=>first.toUpperCase()+rest);
      // Route card and formation actions to the same controller as map clicks.
      return code.replace('cards.set(s.id,','b.dataset.squad=s.id; cards.set(s.id,')
        .replace('get linking() { return linking; }','get linking() { return linking; }, set linking(v){linking=v;}');
    }
    return code;
  }
}]});
await bundle.write({format:'iife',file:out+'/hud.js'});
await bundle.close();
