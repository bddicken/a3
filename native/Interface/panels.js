import {HULLS} from '../../src/hulls.js';

// Presentation for the Mac player. The full mission verse remains on the
// title stone and the objectives heading, even after the opening note fades.
export const briefings={
  level1:'Start with a woodcutter. Build a bakery and feed the village.',
  level2:'Arm twelve soldiers and drive the raiders from the ford.',
  level3:'Mine coal and iron to arm twelve soldiers in mail.',
  level4:'Guard both causeways against five raids.',
  level5:'Mint gold and raise six riders to break the camp.',
  level6:'Take all three posts. No reinforcements will come.',
  level7:'Stock the king’s goods before each deadline. Fish comes first.',
  level8:'Free the captives in both camps while guarding your village.',
  level9:'Defend the storehouse through eight assaults.',
  level10:'Cross the ford and take the hold. Expect raids after each victory.',
  level11:'Wall in the keep between the northern pass and the southern ford.',
  level12:'Protect the keep. Ride out to destroy the siege engines.',
  level13:'Guard your catapults and rams on the way to the Black Keep.',
  level14:'Raise a second dragon and burn the red nest to the west.',
  level15:'Send a cog for iron. Clear the channel and land at Corsair Cove.',
  level16:'Break the fleet. Land troops behind the shore batteries.',
};

// The sign borrows this list from the in-game controls drawer. Avoid
// advertising tools that the current map doesn't offer.
export function setupControls(world,menu){
  const help=document.getElementById('help'),options=document.getElementById('stylepanel');
  const tools=world.buildGroups.flatMap(([,keys])=>keys);
  const keys=[
    ['Drag · WASD · Arrows','Pan'],['Right-drag · Q E','Turn'],['Pinch · Scroll · + −','Zoom'],
    ['Home · 0','Reset view'],['Space','Pause'],['Esc','Cancel'],
    ['M','Menu'],['F1','Hide UI'],
  ];
  const walls=tools.includes('wall');
  if(menu||walls)keys.push(['R · V','Road · Wall']);
  else if(tools.length)keys.push(['R','Road']);
  if(!menu&&tools.length)keys.push(['Shift-drag',walls?'Remove road or wall':'Remove road'],['Shift','Keep placing · Order 5']);
  if(!menu&&world.battle){
    const sea=tools.includes('shipyard'),flight=tools.includes('dragonfarm');
    keys.push(['Click','Select, then order'],['Shift-click','Add squad or storm'],
      ['1–9 · Tab','Choose squad'],['F',sea?'Army, then fleet':'Select army'],['H · C','Halt · Storm'],
      ['[ ]','Change ranks'],['X · L','Split · Link']);
    if(sea||flight)keys.push(['Y','Follow'],['G',sea&&flight?'Repair or heal':sea?'Repair at shipyard':'Heal at roost']);
    if(sea)keys.push(['L','Land troops']);
  }
  help.innerHTML=keys.map(([key,label])=>`<div><kbd>${key}</kbd>${label}</div>`).join('');
  // These share the space under the gear. Switching drawers should never
  // leave one obscuring the other, even with a full roster beside it.
  const gear=document.getElementById('workbtn'),question=document.getElementById('helpbtn');
  gear.title='Settings';
  gear.setAttribute('aria-label','Settings');
  gear.setAttribute('aria-controls',options.id);
  question.setAttribute('aria-controls',help.id);
  // Close the other drawer before the clicked button toggles its own.
  gear.addEventListener('click',()=>{if(!help.hidden)question.click();},true);
  question.addEventListener('click',()=>{if(!options.hidden)gear.click();},true);
  options.querySelector('h2.demo-only').textContent='Settings';
  options.querySelector('.liblink[href*=assets]').textContent='Models';
  options.querySelector('.liblink.battle').textContent='Battle';
  options.querySelector('.liblink.menu').textContent='Menu';
}

export function setupMissions(){
  for(const stone of document.querySelectorAll('#menu .levels .begin')){
    const action=stone.querySelector('em'),won=stone.querySelector('.mark.won');
    const saved=action.textContent==='Continue';
    stone.classList.toggle('saved',saved);
    const label=`${action.textContent} ${stone.querySelector('small').textContent} · ${stone.querySelector('span').textContent}${won?', completed':''}`;
    stone.setAttribute('aria-label',label);
    stone.title=label+'\n'+stone.title;
  }
  const goals=document.getElementById('goals'),head=goals.querySelector('.head');
  head.setAttribute('aria-expanded','true');
  head.addEventListener('click',()=>head.setAttribute('aria-expanded',String(!goals.classList.contains('folded'))));
}

// These cards already show the recipe, cost, or exchange rate in the
// controls below. Keep the original description available on the name.
const summaries={
  market:'',school:'',barracks:'',dragonfarm:'',shipyard:'',siegeshop:'',quay:'',
  storehouse:'Home to carriers and builders.',
  woodcutter:'Cuts and replants nearby trees.',
  farm:'Grows grain in the fields out front.',
  pigfarm:'Supplies the butcher and tannery.',
  vineyard:'Makes wine from its own grapes.',
  fishery:'Fishes the nearest shore.',
  inn:'Serves meals to villagers.',
  smelter:'',tannery:'',mill:'',butcher:'',stables:'',
  mint:'Gold pays for training.',
  weaponshop:'',armorshop:'',weaponsmith:'',armorsmith:'',
  gate:'Your people can pass. Enemies must break through.',
  wall:'Joins walls, towers, gates and the keep.',
  palisade:'Can be reinforced with a stone wall.',
  walltower:'',bastion:'Stronger than a wall tower.',keep:'Your strongest fortification.',
  battery:'Two cannons target ships only.',
};

const roles={
  cog:`${HULLS.cog.room} troops or ${HULLS.cog.hold} goods · Unarmed`,
  cutter:`Fast · ${HULLS.cutter.guns.n} light guns per side`,
  galleon:`Slow · ${HULLS.galleon.guns.n} heavy guns per side`,
  catapult:'Breaks towers and walls at range.',
  ram:'Breaks gates and walls up close.',
};

// Called only when the shared inspector replaces its contents, never on
// progress-bar ticks. Keep the player's comparison preference on the panel.
export function inspectBuilding(panel,b){
  const name=panel.querySelector('h2'),desc=panel.querySelector('.body > p:first-child');
  name.title=b.def.desc;
  if(b.team||b.state==='site')return;
  const summary=summaries[b.type];
  if(summary==='')desc.remove();
  else if(summary)desc.textContent=summary;
  if(b.def.recruit){
    const heading=panel.querySelector('h3');
    const stats=document.createElement('button');
    stats.type='button';
    stats.className='btn-stone';
    stats.textContent='Stats';
    stats.title='Compare combat stats';
    stats.setAttribute('aria-pressed',String(panel.classList.contains('comparing')));
    stats.onclick=()=>stats.setAttribute('aria-pressed',String(panel.classList.toggle('comparing')));
    heading.classList.add('recruit');
    heading.append(stats);
  }
  if(b.def.trade){
    const trade=panel.querySelector('[data-act="trade"]');
    trade.before(trade.querySelector('small'));
  }
  for(const option of panel.querySelectorAll('[data-act=ship], [data-act=engine]')){
    const role=roles[option.dataset.arg];
    if(!role)continue;
    const use=option.querySelector('.use');
    use.title=use.textContent;
    use.textContent=role;
  }
  const note=panel.querySelector('p.note:last-of-type');
  if(!note)return;
  if(b.def.nest)note.textContent='Flies over walls. Watch for archers and towers. Press G to return and heal.';
  if(b.def.ships)note.textContent='Dock here to unload or repair.';
  if(b.def.quay)note.textContent='Select a cog, then this quay to ferry goods home.';
  if(panel.querySelector('.orders')){
    const waiting=panel.querySelector('.state + p.note');
    if(waiting){waiting.textContent='Another order has priority.';note.remove();}
    else note.textContent='Orders take priority.';
  }
}
