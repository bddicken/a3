import '../../src/ui-tex.js';
import {drawCursor,HOTSPOTS} from '../../src/cursors.js';
import {initUI} from '../../src/ui.js';
import {initBattleUI} from '../../src/battle-ui.js';
import {initCampaign,LEVELS} from '../../src/campaign.js';
import {BUILDINGS,STATIONS} from '../../src/world.js';
import {briefings,buildingTip,inspectBuilding,setupControls,setupMissions} from './panels.js';

const $=id=>document.getElementById(id);
const post=(op,args={})=>window.webkit.messageHandlers.acre.postMessage({op,...args});
const original=document.body.innerHTML;
const squadCache=new Map();
// WebKit's resolution media query reports the display's backing scale.
// devicePixelRatio also reflects the player's fractional page zoom.
function fitType(){
  document.documentElement.classList.toggle('compact',window.devicePixelRatio<.85);
}
fitType();
window.addEventListener('resize',fitType);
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
  for(const op of ['order','trade','engine','ship','demolish','recruit','train']){
    world[op]=(b,key,arg)=>post(op,{id:b.id,key:key||'',...(op==='order'?{amount:arg}:op==='trade'?{other:arg}:{})});
  }
  world.buildEngine=world.engine;world.buildShip=world.ship;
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
  ui=initUI({world,audio,buildingTip,inspectBuilding,signal:listeners.signal,onTool:key=>post('tool',{key:key||''}),onSpeed:speed,
    onTime:x=>post('time',{x}),onUnitScale:x=>post('size',{x}),
    onGraphics:(key,amount)=>post('graphics',{key,amount}),onGraphicsAuto:()=>post('graphics',{key:'auto'})});
  $('stockbtn').addEventListener('click',()=>post('stores',{amount:+!$('stock').hidden}));
  $('time').value=model.day;$('uscale').value=model.size;
  if(world.battle)army=initBattleUI({world,view,audio,setSpeed:speed,level:scenario!=='battle',auto:scenario==='siege'});
  setupControls(world,model.menu);
  if(level||model.menu){
    campaign=initCampaign({world,level:level||{...LEVELS[1]},briefing:briefings[scenario],menu:model.menu,audio,resumed:model.resumed,signal:listeners.signal,
      saved:{...state.campaign,won:model.continued},status:L=>({won:model.wins.includes(L.id),saved:model.saves.includes(L.id)}),
      onBegin:()=>{body.remove('menu');post('resume');},onReset:()=>post('clear'),
      onRetry:()=>post('restart'),onKeepPlaying:()=>post('continue'),onGoto:(x,z)=>post('goto',{x,z})});
    setupMissions();
    // WebKit freezes transitions at the first frame in an occluded window.
    // Let background screenshot runs reach the selected settings page.
    if(model.testing&&document.hidden)
      for(const page of document.querySelectorAll('#menu .page'))page.style.transition='none';
  }
  $('zoom').oninput=e=>post('distance',{x:90*Math.pow(4/90,+e.target.value/100)});
  $('in').onclick=()=>post('zoom',{x:.29});
  $('out').onclick=()=>post('zoom',{x:-.29});
  $('home').onclick=()=>post('home');
  $('stylepanel').querySelector('.links').insertAdjacentHTML('afterbegin','<button class="btn-stone" id="restart">Restart</button>');
  $('restart').onclick=()=>{
    const b=$('restart');
    if(b.armed)return post('restart');
    b.armed=true;b.textContent='Restart map?';
    setTimeout(()=>{b.armed=false;b.textContent='Restart';},3500);
  };
}
function regions(){
  const el=$('goals');
  document.body.classList.toggle('inspecting',!$('info').hidden);
  if(el&&!el.hidden)document.documentElement.style.setProperty('--goals-end',el.getBoundingClientRect().bottom+'px');
  // The same row can fit alongside a small inspector but hit a full set of
  // orders. Measure the actual tiles, including WebKit's text sizing.
  const row=document.querySelector('#buildbar .items');
  const left=document.querySelector('#info:not([hidden]), #bt-orders:not(.none)');
  document.body.classList.toggle('stacked',!!(row&&left&&row.offsetWidth&&
    left.getBoundingClientRect().right+10>row.getBoundingClientRect().left));
  const list=[];
  for(const item of document.querySelectorAll('#menu:not([hidden]), #victory:not([hidden]), #goals, #gallery, #legend, #repertoire, #model-help, #lens, #hud .panel, #stylepanel, #info, #hud .note, #bt-over, #bt-roster, #bt-orders, #bt-tools, #buildbar .items, #buildbar .tabs, #dock button, #dock a')){
    const r=item.getBoundingClientRect();
    if(r.width&&r.height&&getComputedStyle(item).visibility!=='hidden')
      list.push([r.left,r.top,r.right,r.bottom]);
  }
  const encoded=JSON.stringify(list);
  if(encoded!==previous){previous=encoded;post('regions',{rects:list});}
}
window.addEventListener('resize',regions);
document.addEventListener('click',regions);
function checkInspection(){
  const board=$('info');
  if(board.hidden||!board.getClientRects().length)return;
  const lens=$('lens').getBoundingClientRect();
  if(lens.width&&board.getBoundingClientRect().top<lens.bottom-1)
    throw Error('The inspection board covers the camera controls');
  for(const row of board.querySelectorAll('.act.soldier')){
    const name=row.querySelector('.nm > :first-child');
    if(name.scrollWidth>name.clientWidth+1)throw Error('Unit name cut short '+row.dataset.arg);
    const count=row.querySelector('.can');
    if(!count)continue;
    if(!!row.querySelector('.stats').offsetHeight!==board.classList.contains('comparing'))
      throw Error('Recruit comparison visibility '+row.dataset.arg);
    const right=count.getBoundingClientRect().left;
    for(const stat of row.querySelectorAll('.stat')){
      if(stat.getBoundingClientRect().right>right-1)
        throw Error('Combat figures overlap the available count '+row.dataset.arg);
    }
  }
}
function checkMissionNames(){
  const ink=document.createRange();
  for(const name of document.querySelectorAll('#menu .front:not([inert]) .levels .begin span')){
    ink.selectNodeContents(name);
    const tag=name.nextElementSibling.getBoundingClientRect();
    if(name.scrollWidth>name.clientWidth+1||ink.getBoundingClientRect().right>tag.left-2)
      throw Error('Mission name runs under the action '+name.textContent);
    const number=name.previousElementSibling;
    ink.selectNodeContents(number);
    if(ink.getBoundingClientRect().right>name.getBoundingClientRect().left-2)
      throw Error('Mission number runs into the name '+number.textContent);
  }
}
function browseModels(direction){
  const choices=[...document.querySelectorAll('#register [data-model]:not([hidden])')];
  if(!choices.length)return;
  const at=choices.findIndex(button=>button.classList.contains('on'));
  const from=at<0&&direction<0?0:at;
  choices[(from+direction%choices.length+choices.length)%choices.length].click();
}
function updateGallery(model){
  $('spin').setAttribute('aria-pressed',String(model.spin));
  $('freeze').textContent=model.frozen?'Play':'Pause';
  $('figure').checked=model.figure;
  if(!$('sundial').matches(':active'))$('sundial').value=model.sundial*100;
  const light=model.sundial;
  $('hour').textContent=light<.08?'Dawn':light<.19?'Morning':light<.32?'Noon':
    light<.435?'Afternoon':light<.49?'Sunset':light<.54?'Dusk':light<.94?'Night':'Dawn';
  for(const b of document.querySelectorAll('#setting [data-stage]'))
    b.setAttribute('aria-pressed',String(+b.dataset.stage===model.backdrop));
}
function gallery(){
  if(viewer)return;
  viewer=true;
  const panel=id=>{
    const node=document.createElement('div');node.className='panel';node.id=id;
    document.body.append(node);
    return node;
  };
  const host=panel('gallery'),label=panel('legend'),acts=panel('repertoire');
  const row=({id,key,title,look,icon})=>`<button class="btn-stone" data-model="${key}" data-code="${id}" data-title="${title}" data-variant="${look}" title="${id} · ${title}">
    <img alt="" width="36" height="36" src="Icons/${icon}.png"><span>${title}</span></button>`;
  const title=k=>k[0].toUpperCase()+k.slice(1);
  host.innerHTML=`<button class="btn-stone" id="back" title="Back (Esc)">Back</button>
    <div id="setting">
      <div role="group" aria-label="Background">
        <button class="btn-stone" data-stage="0">Hall</button>
        <button class="btn-stone" data-stage="1">Grass</button>
        <button class="btn-stone" data-stage="2">Grey</button>
      </div>
      <label for="sundial">Light <output for="sundial" id="hour"></output></label>
      <input id="sundial" type="range" min="4" max="96" step="1" title="Time of day">
      <label id="reference"><input type="checkbox" id="figure"> Builder for scale</label>
      <label id="parcel" hidden>Carry <select id="cargo">
        <option value="">Nothing</option>${REGISTER.flatMap(g=>g.items).filter(r=>r.key.startsWith('goods:'))
          .map(r=>`<option value="${r.key.slice(6)}">${r.title}</option>`).join('')}
      </select></label>
      <input id="seek" type="search" placeholder="Name or ID" aria-label="Search models" autocomplete="off" spellcheck="false">
    </div>
    <div id="register">`+REGISTER.map(group=>`<h2>${group.name}</h2>`+group.items.map(row).join('')).join('')+
    '<p id="noMatch" hidden>No matches</p></div>';
  document.body.classList.add('gallery');
  $('sundial').oninput=e=>post('sundial',{x:e.target.valueAsNumber/100});
  $('figure').onchange=e=>post('figure',{amount:+e.target.checked});
  const search=$('seek'),register=$('register');
  search.onfocus=()=>post('editing',{amount:1});
  search.onblur=()=>post('editing',{amount:0});
  search.oninput=()=>{
    const q=search.value.trim().toLowerCase();
    let title,matches=0;
    for(const item of register.children){
      if(item.tagName==='H2'){title=item;title.hidden=true;continue;}
      if(!item.dataset.model)continue;
      item.hidden=!(item.dataset.code+' '+item.dataset.title+' '+item.dataset.model).toLowerCase().includes(q);
      if(!item.hidden){title.hidden=false;matches++;}
    }
    $('noMatch').hidden=matches>0;
    register.scrollTop=0;
    if(!q)button?.scrollIntoView({block:'nearest'});
  };
  search.onkeydown=e=>{
    if(e.key==='Enter'){
      register.querySelector('[data-model]:not([hidden])')?.click();
      search.blur();
    }else if(e.key==='Escape'){
      search.value='';search.oninput();search.blur();
    }else if(e.key==='ArrowDown'||e.key==='ArrowUp')browseModels(e.key==='ArrowDown'?1:-1);
    else return;
    e.preventDefault();e.stopPropagation();
  };
  let button,look=0,pose='idle',helpOpen=false;
  const loads=$('cargo'),loaded=new Set(['idle','walk','take','putdown']);
  const grips=new Set(['sack','tote','haul','lift','restLog','restSack','restLoad','takeTimber','setTimber','takeSack','setSack']);
  loads.onchange=()=>{
    if(!loads.value&&(pose==='take'||pose==='putdown'))perform('idle');
    else perform(loaded.has(pose)?pose:'walk');
  };
  const verbs={idle:'Rest',fight:'Attack',cut:'Slash',charge:'Charge',die:'Fall',cheer:'Cheer',dejected:'Defeat',flourish:'Celebrate',
    work:'Work',restLoad:'Hold',restSack:'Rest with grain',restLog:'Rest with log',lift:'Carry stone',haul:'Haul logs',
    sack:'Carry grain',tote:'Deliver',bind:'Bind',pickup:'Lift',putdown:'Set down',flinch:'Hit',scatter:'Feed',take:'Collect'};
  function perform(key){
    pose=key;
    if(!loaded.has(pose))loads.value=key==='pickup'?'log':'';
    if((key==='take'||key==='putdown')&&!loads.value)loads.value='bread';
    const type=button.dataset.model.split(':')[1];
    const bench=Object.entries(STATIONS).find(([id,s])=>s.anim===pose&&BUILDINGS[id].worker===type)?.[1];
    post('perform',{key,other:bench?.kind||'',x:bench?.off||0,item:loads.value});
    for(const b of acts.querySelectorAll('[data-pose]'))b.classList.toggle('on',b.dataset.pose===pose);
  }
  function display(){
    const key=button.dataset.model,[type,kind]=key.split(':');
    $('reference').hidden=type!=='building'&&!/^T-/.test(button.dataset.code);
    const clips=type==='person'?PERFORMANCES[kind].filter(k=>!grips.has(k)):[];
    $('parcel').hidden=!clips.includes('pickup');
    const count=clips.length?4:COLOURS.includes(kind)?2:1;
    look=(look+count)%count;
    label.innerHTML=`<small>${button.dataset.code}</small><strong>${button.dataset.title}</strong>`+(count===1?'':
      `<button class="btn-stone" data-look="-1" aria-label="Previous appearance">‹</button>`+
      `<span>${count===2?(look?'Crimson':'Azure'):'Look '+(look+1)+' / '+count}</span>`+
      `<button class="btn-stone" data-look="1" aria-label="Next appearance">›</button>`);
    acts.innerHTML='<div class="row"><button class="btn-stone" data-lens="-.25" title="Zoom out">−</button>'+
      '<button class="btn-stone" data-lens=".25" title="Zoom in">+</button>'+
      '<button class="btn-stone" id="recenter" title="Recenter (Home)" aria-label="Recenter">⌂</button>'+
      '<button class="btn-stone" id="freeze" title="Space">Pause</button>'+
      '<button class="btn-stone" id="spin">Turntable</button>'+
      `<button class="btn-stone" id="model-keys" title="Controls" aria-label="Controls" aria-controls="model-help" aria-expanded="${helpOpen}">?</button></div>`+
      `<div class="panel" id="model-help" ${helpOpen?'':'hidden'}>← → browse · Drag to turn · Right-drag to pan · Pinch to zoom</div>`+
      (clips.length?'<div id="poses">'+clips.map(k=>`<button class="btn-stone ${k===pose?'on':''}" data-pose="${k}">${verbs[k]||title(k)}</button>`).join('')+'</div>':'');
    post('model',{key,amount:look});
    updateGallery(current);
    if(pose!=='idle'||loads.value)perform(pose);
    requestAnimationFrame(regions);
  }
  host.onclick=e=>{
    if(e.target.dataset.stage!=null){post('backdrop',{amount:+e.target.dataset.stage});return;}
    const chosen=e.target.closest('[data-model]');
    if(!chosen)return;
    button?.classList.remove('on');button=chosen;button.classList.add('on');
    button.scrollIntoView({block:'nearest'});
    look=+button.dataset.variant;pose='idle';loads.value='';display();
  };
  label.onclick=e=>{
    if(!e.target.dataset.look)return;
    if(button.dataset.model==='other:dragon'){
      const next=register.querySelector('[data-model="other:dragon"][data-variant="'+(1-look)+'"]');
      if(next.hidden){search.value='';search.oninput();}
      next.click();
    }else{look+=+e.target.dataset.look;display();}
  };
  acts.onclick=e=>{
    const t=e.target;
    if(t.dataset.pose)perform(t.dataset.pose);
    if(t.dataset.lens)post('lens',{x:+t.dataset.lens});
    if(t.id==='recenter')post('recenter');
    if(t.id==='model-keys'){
      helpOpen=!helpOpen;
      $('model-help').hidden=!helpOpen;
      t.setAttribute('aria-expanded',String(helpOpen));
    }
    if(t.id==='spin')post('spin',{amount:+!current.spin});
    if(t.id==='freeze'){
      post('freeze',{amount:+!current.frozen});
    }
  };
  $('back').onclick=()=>{
    search.blur();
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
    const browse=m.browse-current.browse;
    const back=m.menu&&current.menu&&version===m.version&&m.menuBack!==current.menuBack;
    Object.assign(current,m);
    if(m.version!==version||m.menu!==oldMenu)start(packet);else applyState(state);
    oldMenu=m.menu;
    if(viewer){
      if(browse)browseModels(browse);
      updateGallery(m);
    }
    if(back){
      if(document.querySelector('#menu .front').inert)$('setback').click();
      else post('resume');
    }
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
        army.linking=m.linking;army.setAtArms(['tower','recruit','nest','ships','quay'].some(k=>selection?.def?.[k]));army.update();
        const mouse=m.pointer;
        if(mouse?.visible){
          const squad=mouse.enemy?state.battle.enemies.find(s=>s.id===mouse.id):squadCache.get(mouse.id);
          if(squad&&mouse.enemy)squad.units=Array.from({length:squad.count},()=>({name:squad.name}));
          const unit=squad?{team:squad.team,kind:squad.kind,squad}:null;
          const fort=mouse.fort?{team:+!mouse.own,def:BUILDINGS[mouse.fort],id:mouse.building,cx:mouse.x,cz:mouse.z}:null;
          army.hover({x:mouse.x,z:mouse.z,wet:mouse.wet},unit,{x:innerWidth*mouse.u,y:innerHeight*mouse.v,shift:mouse.shift},fort);
        }else army.hover();
        document.querySelector('#bt-tools button')?.classList.toggle('on',m.auto);
      }
      if(campaign)campaign.update();
    }
    if(!$('time').matches(':active'))$('time').value=m.day;
    if(!$('zoom').matches(':active'))$('zoom').value=100*Math.log(90/m.distance)/Math.log(90/4);
    if(!document.querySelector('#gfx input:active'))ui.setGraphics(m,m.custom?'':['','Low','Medium','High','Best'][m.terrain],m.custom||m.terrain<4||m.res<5);
    regions();
    if(m.testing&&!m.menu)checkInspection();
    if(m.testing&&m.menu&&!viewer)checkMissionNames();
    if(m.probe&&m.probeId!==window.lastProbe){
      window.lastProbe=m.probeId;
      const btn=document.querySelector(m.probe);
      if(!btn)throw Error('Control missing '+m.probe);
      if(!btn.getClientRects().length||btn.closest('[inert]')||getComputedStyle(btn).visibility!=='visible')
        throw Error('Control hidden '+m.probe);
      if(btn.closest('#bt-orders:is(.flying,.afloat)')){
        for(const key of document.querySelectorAll('#bt-orders .bt-btn')){
          const box=key.getBoundingClientRect();
          if(!box.width)continue;
          const span=key.querySelector('span');
          const word=document.createRange();word.selectNodeContents(span);
          const ink=word.getBoundingClientRect();
          if(ink.left<box.left+2||ink.right>box.right-2)throw Error('Order text overflow '+key.dataset.order);
        }
      }
      if(btn.tagName==='SELECT'){
        btn.value=m.probeText||'';
        if(btn.value!==m.probeText)throw Error('Missing option '+m.probeText);
        btn.dispatchEvent(new Event('change',{bubbles:true}));
      }else if(btn.type==='search'){
        btn.value=m.probeText||'';
        btn.dispatchEvent(new Event('input',{bubbles:true}));
      }else if(btn.type==='range'){
        btn.value=m.probeValue;
        btn.dispatchEvent(new Event('input',{bubbles:true}));
      }else btn.click();
      if(btn.dataset.code){
        const thumbnail=btn.querySelector('img');
        if(!thumbnail.naturalWidth)throw Error('Missing miniature '+btn.dataset.code);
        post('probe',{amount:m.probeId,key:btn.dataset.code,other:btn.dataset.model,
          target:+btn.dataset.variant,id:btn.parentElement.querySelectorAll('[data-code]').length});
      }else post('probe',{key:m.probe,amount:m.probeId});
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
// WebKit only owns the HUD. Give AppKit the same artwork and original
// click positions for the transparent area over the map.
for(const [key,[x,y]] of Object.entries(HOTSPOTS)){
  const data=drawCursor(key,2).toDataURL('image/png').split(',')[1];
  post('pointer',{key,x,y,data});
}
