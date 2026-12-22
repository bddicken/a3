import '../../src/ui-tex.js';
import {initUI} from '../../src/ui.js';
import {initBattleUI} from '../../src/battle-ui.js';
import {initCampaign,LEVELS} from '../../src/campaign.js';
import {BUILDINGS,RES_NAMES,STATIONS} from '../../src/world.js';
import {bIconHtml,uIconHtml,rIconHtml} from './icons.js';

const $=id=>document.getElementById(id);
const post=(op,args={})=>window.webkit.messageHandlers.acre.postMessage({op,...args});
const original=document.body.innerHTML;
const squadCache=new Map();
let listeners,world,ui,army,campaign,selection,scenario,version,oldMenu,previous,tool,view,viewer=false;
const current={};
function applyState(state){
  const battle=world.battle;
  Object.assign(world,state,{
    rules:{dues:state.dues},sought:new Set(state.sought),horses:()=>state.horses,
    maxHp:b=>b.strength,ordered:b=>b.ordered,engineLacks:b=>b.lacks,canDemolish:b=>b.demolish,
    canRecruit:key=>state.recruits.includes(key),canDismiss:key=>state.canTrain.includes(key),
    nextRaid:()=>state.raid,buildings:[],scorch:{length:state.burnt},
    dismiss:key=>post('dismiss',{key}),
    raiseDragon:(b,on)=>post('dragon',{id:b.id,key:on?'raise':'cancel'}),
  });
  for(const op of ['order','trade','engine','demolish','recruit','train']){
    world[op]=(b,key,arg)=>post(op,{id:b.id,key:key||'',...(op==='order'?{amount:arg}:op==='trade'?{other:arg}:{})});
  }
  world.buildEngine=world.engine;
  if(state.battle){
    const b=state.battle;
    const ids=new Set(b.squads.map(s=>s.id));
    for(const s of squadCache.values())if(!ids.has(s.id))s.units=[];
    world.battle=Object.assign(battle||{},b,{
      destFor:(x,z)=>({x,z}),alive:t=>b.alive[t],canDismiss:s=>s.canDismiss,waveLeft:i=>b.waves.find(v=>v.id===i)?.left,
      squads:b.squads.map(s=>{
        if(!squadCache.has(s.id))squadCache.set(s.id,{});
        return Object.assign(squadCache.get(s.id),s);
      })
    });
  }
}
function start(packet){
  const {model,state}=packet;
  scenario=model.scenario;version=model.version;
  listeners?.abort();listeners=new AbortController();
  // WebKit keeps the same document across maps. Release the one-off wood
  // and engraved stone images when their board leaves the screen.
  for(const piece of document.querySelectorAll('.sign, .sign .btn-stone')){
    if(piece._art)URL.revokeObjectURL(piece._art);
  }
  document.body.innerHTML=original;
  document.body.className='';
  viewer=false;tool=selection=army=campaign=null;previous='';
  squadCache.clear();world={};view={};
  applyState(state);
  const active=LEVELS[+scenario.slice(5)];
  const level=active||state.sandbox;
  const body=document.body.classList;
  body.toggle('battle',scenario==='battle');body.toggle('level',!!active);
  body.toggle('march',!!active?.march||scenario==='siege');body.toggle('menu',model.menu);
  const audio={start(){},play:key=>post('sound',{key}),say:key=>post('sound',{key:'voice.'+key}),
    on:model.fx,musicOn:model.music,volume:model.volume,
    setOn(v){this.on=v;post('effects',{amount:+v});},
    setMusic(v){this.musicOn=v;post('music',{amount:+v});},
    setVolume(x){this.volume=x;post('volume',{x});}};
  try{localStorage.setItem('hv-stores',model.stores?'1':'0');}catch{}
  const speed=x=>post('speed',{x});
  ui=initUI({world,audio,signal:listeners.signal,onTool:key=>post('tool',{key:key||''}),onSpeed:speed,
    onTime:x=>post('time',{x}),onUnitScale:x=>post('size',{x}),
    onGraphics:(key,amount)=>post('graphics',{key,amount}),onGraphicsAuto:()=>post('graphics',{key:'auto'})});
  $('stockbtn').addEventListener('click',()=>post('stores',{amount:+!$('stock').hidden}));
  $('time').value=model.day;$('uscale').value=model.size;
  if(world.battle)army=initBattleUI({world,view,audio,setSpeed:speed,level:scenario!=='battle',auto:scenario==='siege'});
  const help=$('help');
  const scroll=[...help.children].find(c=>/zoom/.test(c.textContent));
  if(scroll)scroll.innerHTML='<kbd>Pinch</kbd> or two-finger scroll to zoom';
  help.insertAdjacentHTML('beforeend','<div><kbd>+</kbd><kbd>−</kbd> zoom · <kbd>Home</kbd> reset</div><div><kbd>M</kbd> menu · <kbd>F1</kbd> hide UI</div>');
  if(level||model.menu){
    campaign=initCampaign({world,level:level||{...LEVELS[1]},menu:model.menu,audio,resumed:model.resumed,signal:listeners.signal,
      saved:{...state.campaign,won:model.continued},status:L=>({won:model.wins.includes(L.id),saved:model.saves.includes(L.id)}),
      onBegin:()=>{body.remove('menu');post('resume');},onReset:()=>post('clear'),
      onRetry:()=>post('restart'),onKeepPlaying:()=>post('continue'),onGoto:(x,z)=>post('goto',{x,z})});
    // WebKit freezes transitions at the first frame in an occluded window.
    // Let background screenshot runs reach the selected settings page.
    if(model.testing&&document.hidden)
      for(const page of document.querySelectorAll('#menu .page'))page.style.transition='none';
  }
  $('zoom').oninput=e=>post('distance',{x:90*Math.pow(4/90,+e.target.value/100)});
  $('in').onclick=()=>post('zoom',{x:.29});
  $('out').onclick=()=>post('zoom',{x:-.29});
  $('home').onclick=()=>post('home');
  $('stylepanel').querySelector('.links').insertAdjacentHTML('afterbegin','<button class="btn-stone" id="restart">Restart map</button>');
  $('restart').onclick=()=>{
    const b=$('restart');
    if(b.armed)return post('restart');
    b.armed=true;b.textContent='Confirm restart';
    setTimeout(()=>{b.armed=false;b.textContent='Restart map';},3500);
  };
}
function regions(){
  const el=$('goals');
  document.body.classList.toggle('inspecting',!$('info').hidden);
  if(el&&!el.hidden)document.documentElement.style.setProperty('--goals-end',el.getBoundingClientRect().bottom+'px');
  const list=[];
  for(const item of document.querySelectorAll('#menu:not([hidden]), #victory:not([hidden]), #goals, #gallery, #legend, #repertoire, #lens, #hud .panel, #stylepanel, #info, #hud .note, #bt-over, #bt-roster, #bt-orders, #bt-tools, #buildbar .items, #buildbar .tabs, #buildbar button, #dock button, #dock a')){
    const r=item.getBoundingClientRect();
    if(r.width&&r.height&&getComputedStyle(item).visibility!=='hidden')
      list.push([r.left,r.top,r.right,r.bottom]);
  }
  const encoded=JSON.stringify(list);
  if(encoded!==previous){previous=encoded;post('regions',{rects:list});}
}
window.addEventListener('resize',regions);
document.addEventListener('click',()=>requestAnimationFrame(regions));
function gallery(){
  if(viewer)return;
  viewer=true;
  const panel=id=>{
    const node=document.createElement('div');node.className='panel';node.id=id;
    document.body.append(node);
    return node;
  };
  const host=panel('gallery'),label=panel('legend'),acts=panel('repertoire');
  const row=(type,k,name,icon='')=>`<button class="btn-stone" data-model="${type}:${k}" data-title="${name}">${icon}${name}</button>`;
  const title=k=>k[0].toUpperCase()+k.slice(1);
  host.innerHTML='<button class="btn-stone" id="back">Back to game</button><div id="register"><h2>Buildings</h2>'+
    Object.keys(BUILDINGS).map(k=>row('building',k,BUILDINGS[k].name,bIconHtml(k))).join('')+
    '<h2>People</h2>'+Object.keys(PERFORMANCES).map(k=>row('person',k,title(k),uIconHtml(k))).join('')+
    '<h2>Dragons</h2>'+row('other','egg','Egg')+row('other','hatchling','Hatchling')+row('other','dragon','Dragon rider')+
    '<h2>Ships and arms</h2>'+['ship','boat','ram','catapult'].map(k=>row('other',k,title(k))).join('')+
    '<h2>Goods</h2>'+Object.entries(RES_NAMES).map(([k,v])=>row('goods',k,v,rIconHtml(k))).join('')+'</div>';
  document.body.classList.add('gallery');
  let button,look=0,pose='idle',paused=false;
  const verbs={idle:'Rest',fight:'Attack',cut:'Slash',charge:'Charge',die:'Fall',cheer:'Cheer',dejected:'Defeat',flourish:'Celebrate',
    work:'Work',restLoad:'Hold',restSack:'Rest with grain',restLog:'Rest with log',lift:'Carry stone',haul:'Haul logs',
    sack:'Carry grain',tote:'Deliver',bind:'Bind',pickup:'Lift',putdown:'Set down',flinch:'Hit',scatter:'Feed',take:'Collect'};
  function perform(key){
    pose=key;
    const type=button.dataset.model.split(':')[1];
    const bench=Object.entries(STATIONS).find(([id,s])=>s.anim===pose&&BUILDINGS[id].worker===type)?.[1];
    post('perform',{key,other:bench?.kind||'',x:bench?.off||0});
    for(const b of acts.querySelectorAll('[data-pose]'))b.classList.toggle('on',b.dataset.pose===pose);
  }
  function display(){
    const key=button.dataset.model,[type,kind]=key.split(':');
    const clips=type==='person'?PERFORMANCES[kind]:[];
    const count=clips.length?4:COLOURS.includes(kind)?2:1;
    look=(look+count)%count;paused=false;
    label.innerHTML=`<strong>${button.dataset.title}</strong>`+(count===1?'':
      `<button class="btn-stone" data-look="-1" aria-label="Previous appearance">‹</button>`+
      `<span>${count===2?(look?'Crimson':'Azure'):'Look '+(look+1)+' / '+count}</span>`+
      `<button class="btn-stone" data-look="1" aria-label="Next appearance">›</button>`);
    acts.innerHTML='<div class="row"><button class="btn-stone" data-lens="-.25" title="Zoom out">−</button>'+
      '<button class="btn-stone" data-lens=".25" title="Zoom in">+</button>'+
      '<button class="btn-stone" id="freeze">Pause</button><span>Drag to turn · Pinch to zoom</span></div>'+
      (clips.length?'<div id="poses">'+clips.map(k=>`<button class="btn-stone ${k===pose?'on':''}" data-pose="${k}">${verbs[k]||title(k)}</button>`).join('')+'</div>':'');
    post('model',{key,amount:look});
    if(pose!=='idle')perform(pose);
    requestAnimationFrame(regions);
  }
  host.onclick=e=>{
    const chosen=e.target.closest('[data-model]');
    if(!chosen)return;
    button?.classList.remove('on');button=chosen;button.classList.add('on');
    button.scrollIntoView({block:'nearest'});
    look=0;pose='idle';display();
  };
  label.onclick=e=>{if(e.target.dataset.look){look+=+e.target.dataset.look;display();}};
  acts.onclick=e=>{
    const t=e.target;
    if(t.dataset.pose)perform(t.dataset.pose);
    if(t.dataset.lens)post('lens',{x:+t.dataset.lens});
    if(t.id==='freeze'){
      paused=!paused;post('freeze',{amount:+paused});t.textContent=paused?'Play':'Pause';
    }
  };
  $('back').onclick=()=>{
    viewer=false;
    for(const node of [host,acts,label])node.remove();
    document.body.classList.remove('gallery');post('model',{key:''});
  };
  host.querySelector('[data-model]').click();
}
document.addEventListener('click',e=>{
  const item=e.target.closest('a,button');if(!item)return;
  let command;
  if(item.matches('a')){
    const target=new URL(item.href);
    if(target.pathname.endsWith('assets.html'))gallery();
    else if(target.searchParams.has('level'))post('map',{key:'level'+target.searchParams.get('level')});
    else if(target.searchParams.has('demo'))post('map',{key:target.searchParams.get('demo')});
    else post('menu');
    command=true;
  }else if(item.dataset.squad){
    post('pick',{id:+item.dataset.squad,shift:e.shiftKey});command=true;
  }else if(item.dataset.order){
    const k=item.dataset.order;
    if(item.getAttribute('aria-disabled')==='true')post('sound',{key:'error'});
    else post('army',{key:({wider:'wide',narrower:'narrow',dismiss:'disband'})[k]||k});
    command=true;
  }else if(item.matches('.bt-done')){post('cancel');command=true;}
  else if(item.matches('#bt-tools button,#bt-over button')){
    if(item.textContent.startsWith('Auto'))post('army',{key:'auto'});else post('restart');
    command=true;
  }
  if(command){e.preventDefault();e.stopImmediatePropagation();}
},true);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isTrusted)post('cancel');});
window.addEventListener('error',e=>post('fault',{key:e.message||'Script',amount:e.lineno}));
window.addEventListener('unhandledrejection',e=>post('fault',{key:String(e.reason)}));
window.paintAcre=packet=>{
  try{
    const {state,model:m}=packet;
    Object.assign(current,m);
    if(m.version!==version||m.menu!==oldMenu)start(packet);else applyState(state);
    oldMenu=m.menu;
    if(!m.menu){
      if(tool!==m.tool){tool=m.tool;ui.setTool(tool||null);}
      ui.setSpeed(m.speed);ui.setPlan(m.planned,m.erase);
      const p=state.picked;
      if(!p)selection=null;
      else selection=Object.assign(selection?.id===p.id?selection:{},p,{def:BUILDINGS[p.type]});
      world.store=p?.store?selection:null;
      ui.select(selection);ui.update();
      if(army){
        army.sel.clear();
        for(const id of m.squads)if(squadCache.has(id))army.sel.add(squadCache.get(id));
        view.follow=m.following&&army.sel.size===1?[...army.sel][0].units[0]:null;
        army.linking=m.linking;army.setAtArms(selection?.def?.tower||selection?.def?.recruit||selection?.def?.nest);army.update();
        const mouse=m.pointer;
        if(mouse?.visible){
          const squad=mouse.enemy?state.battle.enemies.find(s=>s.id===mouse.id):squadCache.get(mouse.id);
          if(squad&&mouse.enemy)squad.units=Array(squad.count);
          const unit=squad?{team:squad.team,kind:squad.kind,squad}:null;
          const fort=mouse.fort?{team:1,def:BUILDINGS[mouse.fort],id:mouse.building,cx:mouse.x,cz:mouse.z}:null;
          army.hover({x:mouse.x,z:mouse.z},unit,{x:innerWidth*mouse.u,y:innerHeight*mouse.v,shift:mouse.shift},fort);
        }else army.hover();
        document.querySelector('#bt-tools button')?.classList.toggle('on',m.auto);
      }
      if(campaign)campaign.update();
    }
    if(!$('time').matches(':active'))$('time').value=m.day;
    if(!$('zoom').matches(':active'))$('zoom').value=100*Math.log(90/m.distance)/Math.log(90/4);
    if(!document.querySelector('#gfx input:active'))ui.setGraphics(m,m.custom?'':['','Low','Medium','High','Best'][m.terrain],m.custom||m.terrain<4||m.res<5);
    regions();
    if(m.probe&&m.probe!==window.lastProbe){
      window.lastProbe=m.probe;
      const btn=document.querySelector(m.probe);
      if(!btn)throw Error('Control missing '+m.probe);
      if(!btn.getClientRects().length||btn.closest('[inert]')||getComputedStyle(btn).visibility!=='visible')
        throw Error('Control hidden '+m.probe);
      if(btn.closest('#bt-orders.flying')){
        for(const key of document.querySelectorAll('#bt-orders.flying .bt-btn')){
          const box=key.getBoundingClientRect();
          if(!box.width)continue;
          const span=key.querySelector('span');
          const word=document.createRange();word.selectNodeContents(span);
          const ink=word.getBoundingClientRect();
          if(ink.left<box.left+2||ink.right>box.right-2)throw Error('Flight order text overflow '+key.dataset.order);
        }
      }
      if(btn.type==='range'){
        btn.value=m.probeValue;
        btn.dispatchEvent(new Event('input',{bubbles:true}));
      }else btn.click();
      post('probe',{key:m.probe});
    }
    if(m.menu&&!window.checkedSign&&m.testing){
      window.checkedSign=true;
      campaign.ready.then(()=>post('sign',{amount:Math.ceil($('menu').querySelector('.sign').getBoundingClientRect().bottom),x:innerWidth,z:innerHeight}));
    }
    if(!window.painted){post('painted');window.painted=true;}
  }catch(error){
    if(!window.faulted)post('fault',{key:error.message+' '+error.stack});
    window.faulted=true;
  }
};
post('ready');
