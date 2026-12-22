// Detail the trades from waist to shoulder. The armholes and cuffs are bound
// to the arm bones. Straps follow the chest over the pectorals and continue
// down the back so a worker is recognisable while walking away.
import {V} from '../../src/geo.js';
import {surface} from '../../src/physique.js';
import {tau,half,profile,sweep,tint,cream,gold,ink,silver,wine,brass,cloth,stud,pearl} from './sewing.mjs';

const buff='#bc6535',ox='#6e321d',strap='#563124',tack='#492520';
const sashColors={
  woodcutter:wine,carrier:'#c93424',builder:'#9d3b26',mason:'#26658b',farmer:'#ad2d20',sawyer:'#237b77',
  miller:'#136796',baker:wine,swineherd:'#b75a29',butcher:'#503d40',vintner:'#842258',fisher:'#2585a7',
  miner:'#ab4226',smelter:'#733027',smith:wine,carpenter:'#2e6d59',tanner:'#4c3831',groom:'#257965',innkeeper:'#8f2030'
};
function baldric(g,side,dst,lod,material,color,width,cross=false){
  const s=side;
  const path=cross?
    [[s*.158,.486,-.118],[s*.164,.546,-.036],[s*.169,.519,.102],[s*.11,.406,.197],[s*.059,.34,.194],[-s*.048,.201,.161],[-s*.152,.088,.119],[-s*.189,.039,.007]]:
    [[s*.141,.467,-.137],[s*.165,.542,-.051],[s*.171,.537,.057],[s*.156,.452,.152],
      [s*.126,.365,.192],[s*.111,.284,.157],[s*.127,.153,.122],[dst,.036,.104]];
  path.unshift([dst,.032,-.119],[s*.091,.201,-.141],[s*.128,.377,-.162]);
  sweep(g,material,color,path,[width*.67,width,width,width*.91],
    {n:lod?13:33,seg:lod?4:10,side:V(s*.2,0,-1),flat:.25});
  if(lod)return;
  const x=s*(cross?.069:.126),y=.36,z=cross?.199:.194;
  g.push({x,y,z,rz:cross?-.612*s:0,ry:s*.16});
  for(const k of [-1,1]){
    brass(g).box(k*width*.79,-.029,0,.008,.058,.011);
    brass(g,cream).box(0,.026*k,0,width*1.67,.008,.01);
  }
  brass(g).box(0,-.003,.006,.007,.03,.006);
  g.pop();
  if(!cross)for(let j=0;j<4;j++){
    const y=.439+.023*j;
    stud(g,s*(.156+.005*j),y,.165-j*.014,.0064,cream);
  }
}

function knot(g,col,lod){
  cloth(g,col).sphere(.201,.043,.075,.055,{sy:.87,sz:.84,seg:lod?6:11,rings:lod?4:7});
  if(lod===2)return;
  for(const a of [-1,1]){
    sweep(g,'wool',a===1?tint(col,1.25):col,[[.193,.047,.077],[.232,.019,.082+.015*a],
      [.255,-.054,.088+a*.039],[.261+.022*a,-.152+a*.056,.076+.091*a]],
      [.023,.042,.036,.029],{side:V(1,.1,0),flat:.22,n:lod?4:9,seg:lod?4:8,veer:.63*a});
  }
}
export function body(g,F,lod){
  const {kind}=F,col=sashColors[kind],n=[32,12,7][lod];
  const double=['builder','mason','miner','smith','carpenter','tanner','miller'].includes(kind);
  const cross=['carrier','farmer','groom','vintner','fisher','swineherd'].includes(kind);
  const apron=['mason','sawyer','miller','baker','butcher','smelter','smith','carpenter','tanner','innkeeper'].includes(kind);
  const collar=apron?cream:col;
  if(double||cross){
    baldric(g,1,.12,lod,'leather',kind==='builder'?buff:ox,.034,cross);
    if(double)baldric(g,-1,-.12,lod,'leather',kind==='builder'?buff:ox,.034,false);
  }
  if(lod===2)return;
  if(kind==='carrier'){
    // Scalloped and braided mantle.
    profile(g,'wool',col,[[.434,.246,.211],[.448,.255,.203],[.481,.284,.177],[.531,.251,.143],
      [.558,.163,.113],[.571,.128,.106]],n,11,(o,a,v)=>{
      o.p.y-=Math.max(0,Math.cos(a))*.079*(1-v);
      o.p.y+=.013*Math.cos(8*a)*(1-v);
      o.c.multiplyScalar(.924+.18*Math.sin(7*a));
    });
    profile(g,'wool',cream,[[.431,.248,.212],[.445,.259,.209]],n,6,(o,a,v)=>{
      o.p.y-=Math.max(0,Math.cos(a))*.079*(1-v*.2);
      o.p.y+=.013*Math.cos(8*a);
    });
    if(!lod){
      g.mat('brass',gold).torus(0,.404,.21,.042,.009,{seg:16,tubeSeg:5});
      g.mat('enamel','#16657a').sphere(0,.404,.212,.039,{sz:.42,seg:14,rings:6});
      stud(g,-.009,.411,.229,.011,cream);
    }
  }else if(kind==='woodcutter'){
    // Curled sheepskin where the heavy jerkin turns back.
    for(let j=0;j<n;j++){
      const a=j*tau/n,x=.145*Math.sin(a),z=.108*Math.cos(a);
      cloth(g,j%3===0?'#e0c58e':'#f0dab0').sphere(x,.558-.019*Math.cos(a),z,.046+.009*Math.sin(23*a+1),{
        sy:.82,sz:1.082,seg:lod?5:8,rings:lod?4:6});
    }
    for(const s of [-1,1]){
      sweep(g,'wool',cream,[[s*.132,.53,.092],[s*.095,.478,.148],[s*.07,.394,.183],[s*.057,.336,.17]],
        [.038,.032,.024,0],{seg:lod?5:9,n:lod?4:11});
      if(!lod)for(let i=0;i<4;i++)stud(g,s*.08,.117+i*.058,.132+i*.009,.011);
    }
    if(!lod)for(let i=0;i<3;i++)for(const s of [-1,1])
      g.mat('leather','#c88b57').rod(V(.079*s,.121+i*.058,.136+i*.009),V(-.079*s,.166+i*.058,.143+i*.009),.004,.004,{seg:5});
  }else{
    const thick=['innkeeper','fisher','farmer','groom','carpenter','vintner','builder'].includes(kind);
    const c=thick?(kind==='innkeeper'?cream:col):tint(col,1.04);
    profile(g,'wool',c,[[.502,.145,.097,0,.021,.009,.003],[.52,.151,.103,0,.012,-.006,.007,.92],
      [.545,.129,.097,0,.009,.002,.005],[.564,.11,.088,0,0,-.007,.003]],n,7,(o,a,v)=>{
      o.p.y-=(thick?.061:.028)*(1-v)*Math.max(0,Math.cos(a));
      o.p.z+=.037*(1-v)*Math.cos(a);
    });
    if(!lod){
      const x=kind==='innkeeper'?0:.064;
      cloth(g,c).sphere(x,.466,.142,.043,{sx:1.14,sz:.82,sy:.86});
      for(const s of [-1,1])sweep(g,'wool',tint(c,s===1?1.17:.85),[[x,.474,.15],[x+s*.032,.439,.161],
        [x+s*.054,.375+(s===1?.03:0),.196]],
        [.026,.028,.013],{flat:.38,n:6,seg:6});
      stud(g,x,.468,.174,.012,gold,8);
    }
  }
  // A wide sash beneath the belt, with a silk edge offset on the bias.
  const sag=(o,a,v)=>{o.p.y+=.011*Math.sin(a*2+.6)+.005*Math.sin(3*a+.41);};
  profile(g,'wool',col,[[.008,.204,.148,0,0,.029,.004],[.043,.211,.154,0,0,.021,.003],
    [.072,.201,.138,0,0,.013,.002],[.093,.192,.125,0,0,.018]],n,13,sag);
  profile(g,'wool',collar,[[.075,.201,.138,0,0,.016],[.086,.199,.135,0,0,.016]],n,7,sag);
  knot(g,col,lod);
}

export function belt(g,F,lod){
  const {kind,war}=F,col=war?F.house.silk:sashColors[kind];
  if(lod===2)return;
  const n=lod?12:30;
  g.mat('leather',strap).cyl(0,.014,0,.244,.249,.065,{seg:n,sz:.854});
  for(const y of [.013,.072])
    g.mat('leather',buff).torus(0,y,0,.247,.006,{rx:half,sy:.855,seg:n,tubeSeg:4});
  brass(g).box(0,.004,.208,.131,.082,.019);
  g.mat('leather',tack).box(0,.016,.217,.109,.057,.012);
  brass(g,cream).box(.015,.04,.224,.066,.009,.009);
  if(lod)return;
  for(let i=-5;i<=5;i++){
    if(i===0)continue;
    const a=i*.355;
    stud(g,.246*Math.sin(a),.047,.218*Math.cos(a),.0084,gold,6);
  }
  if(['woodcutter','miner','tanner','innkeeper','fisher','mason','carpenter','butcher','farmer'].includes(kind))return;
  // A little leather purse with an enamel flap.
  g.push({x:.173,y:.042,z:.166,ry:.727});
  g.mat('leather',tack).sphere(0,-.105,0,.092,{sx:1.011,sz:.571,sy:1.166,seg:14,rings:7});
  g.mat('leather',ox).sphere(0,-.061,.025,.09,{sz:.519,sy:.661,seg:12,rings:8});
  g.mat('leather',col).box(0,-.125,.065,.03,.081,.013,{rx:-.085});
  stud(g,0,-.106,.074,.0125,cream);
  g.pop();
}

export function cuff(g,F,lod,side){
  if(lod===2)return;
  const n=lod?8:18,heavy=F.war&&!F.light,key=heavy?'iron':'leather';
  const col=heavy?'#71869b':F.war?strap:ox;
  profile(g,key,col,[[-.228,.066],[-.211,.074],[-.12,.088],[-.078,.092]],n);
  for(const [y,r] of [[-.22,.071],[-.114,.089],[-.088,.093]]){
    pearl(g,y,r,.005,heavy?gold:y===-.114?buff:cream,1,n);
  }
  if(!lod){
    for(let j=-2;j<=2;j++){
      const a=.42*j;
      stud(g,side*.087*Math.cos(a),-.15,.087*Math.sin(a),.0074,gold,6);
    }
    if(heavy)for(const x of [-.032,0,.032]){
      brass(g,cream).beam(V(x,-.106,.091-.32*Math.abs(x)),V(x,-.209,.071-.31*Math.abs(x)),.006,.007);
    }
  }
}

export function sleeve(g,F,lod,s){
  if(lod===2)return;
  const c=sashColors[F.kind]||F.house.silk;
  const bare=['smith','mason','woodcutter','butcher','sawyer','miner','smelter','tanner','axeman'].includes(F.kind);
  const n=lod?8:19;
  if(bare&&s===1){
    g.push({rz:.116});
    cloth(g,c).cyl(0,-.172,0,.103,.099,.057,{seg:n});
    cloth(g,cream).torus(0,-.163,0,.103,.004,{rx:half,seg:n,tubeSeg:4});
    if(!lod){
      cloth(g,c).sphere(.102,-.13,.017,.025,{sy:.79,seg:7,rings:4});
      for(const a of [-1,1])cloth(g,c).box(.112,-.207,.021+a*.013,.011,.081,.026,{rz:.074,rx:-a*.319});
    }
    g.pop();
    return;
  }
  if(bare)return;
  if(!F.war){
    g.push({rz:s*.11});
    profile(g,'wool',cream,[[-.116,.105],[-.093,.118,.122,0,0,.009,.004],[-.064,.112,.116],[-.054,.098]],n,8);
    cloth(g,c).torus(0,-.096,0,.119,.006,{rx:half,seg:n,tubeSeg:4});
    if(!lod)stud(g,s*.105,-.075,.043,.012);
    g.pop();
  }
}
