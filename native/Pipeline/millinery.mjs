// Soft caps are cut on the bias. Helmets follow the same high brow line, with
// room for the archers' hoods, the smith's knot and the horseman's panache.
import {CatmullRomCurve3} from 'three';
import {V} from '../../src/geo.js';
import {surface} from '../../src/physique.js';
import {tau,half,profile,sweep,tint,cream,gold,ink,silver,wine,brass,cloth,stud,pearl} from './sewing.mjs';
const rivet='#f5d478',sand='#ecc47c',white='#fff4dc';
export const plumeHeight=F=>F.hat==='nasal'?.351:F.hat==='sallet'?.315:F.hat==='kettle'?.312:.29;
export const plumed=F=>['sallet','nasal','kettle'].includes(F.hat)||['axeman','scout'].includes(F.kind);

// A curved, broken vane around a gilt rachis. Centre, rim, and steps have
// different normals. Keep the silhouette when the camera reaches map distance.
export function feather(g,color,pts,width,lod,normal=V(1,0,0)){
  const path=new CatmullRomCurve3(pts.map(p=>V(...p))),n=[24,9,5][lod],s=lod?2:6;
  const shape=[];
  for(let j=0;j<=n;j++){
    const t=j/n;
    const p=path.getPoint(t),dir=path.getTangent(t);
    const thin=normal.clone().applyAxisAngle(dir,.65*t-.26);
    const across=dir.clone().cross(thin).normalize(),out=across.clone().cross(dir).normalize();
    const r=width*Math.pow(Math.sin(Math.PI*t),.65)*(.69+t*.55);
    shape.push({p,dir,out,across,r});
  }
  g.raw('wool',surface(s,n,(u,v,o)=>{
    const i=Math.round(v*n),{p,dir,out,across,r}=shape[i],m=2*u-1,k=Math.abs(m);
    const nick=!lod&&(m<0?i%6===3:i%7===4)&&k>.72;
    o.p.copy(p).addScaledVector(across,m*r*(nick?.51:1)).addScaledVector(out,(1-k)*r*.224)
      .addScaledVector(dir,r*k*(nick?.91:.55));
    o.c.set(color).multiplyScalar((m>0?1.23:.83)*(.55+.62*v)*(nick?.76:1));
  },{closed:false}));
  if(lod)return;
  const stem=shape.filter((_,i)=>i%3===0).map(({p,out,r})=>p.clone().addScaledVector(out,r*.236));
  sweep(g,'brass',cream,stem,[width*.078,width*.035,width*.007],{n:12,seg:5});
}

export function panache(g,F,lod){
  const {kind,house}=F,hero=kind==='knight',light=['axeman','scout'].includes(kind);
  const {silk,white,accent,deep}=house;
  const len=hero?1.2:light?.827:kind==='swordsman'?.92:.66;
  g.push({s:len,rz:light?.41:hero?-.11:.11});
  const fans=hero?5:kind==='scout'?3:2;
  for(let i=0;i<fans;i++){
    const s=i%2?1:-1,m=Math.ceil(i/2),x=i===0?0:s*(.086*m);
    const y=.25-.0515*m,z=-.424+.036*i;
    feather(g,[silk,white,accent,deep,silk][i],[[0,0,0],[x*.31,.119,.036-.017*m],
      [x*.61,y,-.087],[x,y-.034,-.261],[x*1.14,y-.214,z],[x*1.11,y-.226,z-.066]],
      i===0?.081:.057,lod,V(1,x*2,.2));
  }
  g.pop();
}

function softHat(g,F,lod){
  const {kind,hat,accent,house}=F;
  const n=[40,14,8][lod],home=house.silk;
  const tone=hat==='hood'?(kind==='carrier'?'#c62e28':house.deep):hat==='coif'?'#edddbc':accent;
  const brim=(r,w,c,y)=>cloth(g,c).torus(0,y,0,r,w,{rx:half,sy:1.108,seg:n,tubeSeg:lod?3:7});
  if(hat==='straw'){
    // Curled edge and a bias weave across the crown. One side curls up above
    // the ear and catches the ribbon, with a spray of rye pinned underneath.
    const roll=(p,a,v)=>{
      const t=Math.min(1,Math.max(0,(.6-v)*3.34)),lift=Math.max(Math.sin(a*1.5-.7),.05);
      p.y+=t*(.012*Math.cos(a)+.027*lift+.022*Math.sin(a-.61));

    };
    g.push({rx:-.143,rz:-.073});
    profile(g,'wool',sand,[[.182,.104],[.17,.222],[.173,.232],[.181,.235],
      [.19,.229],[.202,.169],[.211,.117],[.267,.113],[.298,.098],[.309,.057],[.304,.0001]],
      lod?n:84,12,(o,a,v)=>{roll(o.p,a,v);o.c.multiplyScalar(1+.08*Math.sin(a*36+v*6));});
    if(!lod){
      for(let j=0;j<5;j++){
        const p=.207+.017*j,r=.119-(j>2?.002*j:0);
        cloth(g,'#ba7e35').torus(0,p,0,r,.0025,{rx:half,seg:36,tubeSeg:4});
      }
      for(let j=0;j<56;j++){
        const a=j/56*tau;
        const r=.238+.009*Math.sin(j*2.733);
        const A=V(.213*Math.sin(a),.176,.213*Math.cos(a));
        const B=V(r*Math.sin(a+.01),.167+.011*Math.sin(j*1.614),r*Math.cos(a+.01));
        roll(A,a,.2);roll(B,a,.1);
        cloth(g,j%2?sand:'#c79046').rod(A,B,.0023,.00051,{seg:4,open:true});
      }
    }
    cloth(g,accent).cyl(0,.219,0,.118,.121,.037,{seg:n});
    if(lod<2){
      pearl(g,.225,.121,.0037,cream,1,n);
      feather(g,cream,[[.098,.226,.052],[.13,.289,.043],[.154,.361,-.038],[.139,.363,-.119]],.024,lod,V(1,0,1));
      stud(g,.099,.244,.065,.019);
    }
    g.pop();
    return;
  }
  if(hat==='toque'){
    profile(g,'wool',white,[[.184,.102,.112],[.225,.114,.127,0,0,0,.003],[.253,.116,.126,.002,0,.006,.006,.79],
      [.278,.141,.14,.012,0,.012,.009],[.316,.159,.142,.02,-.015,.013,.013],[.364,.146,.13,.029,-.02,.016,.012],
      [.399,.091,.085,.042,-.035,.017,.011],[.41,.003,.003,.045,-.028]],n,9);
    cloth(g,'#fff1d5').cyl(0,.189,0,.119,.114,.054,{sz:1.124,seg:n});
    brim(.114,.006,wine,.197);brim(.116,.004,'#e89636',.206);
    return;
  }
  if(hat==='hood'){
    // A liripipe thrown back over a rolled chaperon. Archers use a deeper
    // hood so it still reads against swordsmen in an archery line.
    const b=kind==='bowman';
    g.push({rx:-.36,rz:b?.063:-.092});
    profile(g,'wool',tone,[[.103,.113,.135],[.153,.138,.156,0,0,.006,.004],
      [.187,.136,.156,.005,0,.01,.006],[.234,.131,.151,.016,.005,.007,.008],
      [.268,.113,.133,.019,-.021,0,.006],[.304,.056,.089,.018,-.053],[.305,.005,.004,.018,-.076]],n,7);
    brim(.13,.025,kind==='carrier'?'#df4834':home,.157);
    if(lod<2){brim(.152,.005,kind==='carrier'?'#ffbd53':gold,.161);brim(.139,.005,house.deep,.134);}
    g.pop();
    sweep(g,'wool',tone,[[0,.26,-.034],[.017,.278,-.124],[.056,.212,-.182],[.092,.071,-.196],[.057,.026,-.226]],
      [.048,.072,.038,.017,.004],{seg:lod?5:12,n:lod?6:15});
    if(lod!==2)stud(g,.057,.027,-.222,.015);
  }else if(hat==='cap'||hat==='coif'){
    const cap=hat==='cap';
    g.push({rx:cap?-.16:-.29,rz:cap?.106:-.065});
    profile(g,'wool',tone,[[.156,.107,.119],[.191,.124,.139,0,0,0,.003],
      [.212,.138,.141,.015,0,.004,.006,.79],[.231,cap?.166:.124,.144,.021,-.009,.007,.006],
      [.273,.129,.121,.026,-.015,.007,.006],[.293,.075,.089,.036,-.024],[.299,.002,.002,.035,-.017]],n,8);
    brim(.119,.023,cap?tint(tone,.66):cream,.18);
    if(lod<2){
      brim(.141,.004,cap?gold:accent,.185);
      brim(.138,.003,cap?cream:accent,.169);
      g.mat('wool',accent).sphere(.029,.301,-.015,.016,{sy:.81,seg:7});
    }
    g.pop();
  }else if(hat==='bandana'){
    g.push({rx:-.26,rz:.083});
    profile(g,'wool',wine,[[.133,.117,.133],[.187,.124,.129],[.228,.102,.113,0,0,0,.007],
      [.266,.065,.075,.012,0,0,.003],[.271,.002,.002]],n);
    brim(.118,.017,'#eb4333',.167);brim(.122,.01,'#ad2231',.19);
    g.pop();
    cloth(g,wine).sphere(.052,.107,-.122,.047,{seg:n,rings:lod?3:7});
    for(let i=0;i<2;i++)sweep(g,'wool',i?wine:'#e95034',[[.052,.1,-.11],[.1-.12*i,.089,-.16],[.181-.227*i,.016,-.15]],
      [.028,.027,.014],{flat:.19,n:lod?3:9,seg:5,veer:.71});
  }
  if((hat==='cap'||hat==='hood')&&(!lod||kind==='woodcutter'||kind==='bowman')){
    const color=kind==='fisher'||kind==='groom'?'#ed7330':kind==='bowman'?house.silk:cream;
    feather(g,color,[[-.121,.189,.046],[-.159,.26,.018],[-.17,.351,-.049],[-.152,.361,-.152],[-.153,.345,-.197]],
      kind==='fisher'?.037:.044,lod,V(-1,0,1));
    if(!lod)feather(g,kind==='bowman'?cream:'#f3ad3b',[[-.121,.186,.044],[-.161,.245,.001],[-.169,.277,-.037],[-.167,.284,-.15]],.024,lod,V(-1,0,1));
    stud(g,-.123,.19,.054,.021);
    if(!lod)stud(g,-.131,.193,.064,.013,tone);
  }
}

function helmet(g,F,lod){
  const {kind,hat,house,war}=F,{silk,deep}=house;
  const n=[32,14,8][lod],kettle=hat==='kettle',peak=hat==='nasal',hide=hat==='leather',high=hat==='sallet';
  const plate=high?'#a5bace':hide?'#784932':'#99a9ba',steel=hide?'leather':'iron';
  g.push({rx:-.116});
  if(kettle){
    profile(g,'iron',plate,[[.178,.126],[.155,.215],[.167,.219],[.199,.178],[.212,.141],[.261,.125],[.299,.08],[.316,.002]],n);
    if(lod<2)pearl(g,.167,.217,.005,cream,1,n);
    cloth(g,silk).cyl(0,.217,0,.136,.145,.027,{seg:n});
    pearl(g,.214,.145,.006,gold,1,n);
  }else if(peak){
    profile(g,'iron',plate,[[.174,.122,.134],[.2,.131,.144],[.248,.121,.133],
      [.303,.09,.093],[.351,.039,.047,0,0,0,.002],[.36,.002]],n);
    cloth(g,silk).cyl(0,.17,0,.134,.133,.028,{sz:1.098,seg:n});
    pearl(g,.169,.134,.006,rivet,1.09,n);
    pearl(g,.201,.131,.005,gold,1.094,n);
  }else{
    const back=high?-.027:0;
    profile(g,steel,plate,[[.146,.125,.136,0,back],[.166,.133,.15,0,back],[.221,.128,.149,0,-.012],
      [.26,.108,.13,0,-.013],[.296,.061,.073,0,-.018],[.31,.003,.003,0,-.015]],n,10,
      (o,a,v)=>{if(high){const fall=Math.max(0,-Math.cos(a))*(1-v);o.p.y-=.064*fall;o.p.z-=.077*fall;}});
    g.mat(steel,hide?'#392026':'#526b8d').cyl(0,.158,0,.138,.14,.05,{sz:1.098,seg:n});
    cloth(g,war?silk:'#b36c32').cyl(0,.173,0,.14,.142,.026,{sz:1.104,seg:n});
    pearl(g,.166,.141,.006,gold,1.101,n);
    pearl(g,.205,.14,.005,cream,1.1,n);
    if(high){
      // A lifted, fluted visor with real pierced breathing slits. The lower
      // edge describes two arcs, leaving a clear opening for the eyes.
      const cols=lod?12:80;
      g.raw('iron',surface(cols,8,(u,v,o)=>{
        const a=(u-.5)*2.84,th=Math.abs(a),f=Math.cos(a);
        const h=.213-.029*th+.012*Math.sin(th*3);
        o.p.set(.145*Math.sin(a)*(1-.12*v),h+.07*v,f*(.162+.043*Math.exp(-th*3))*(1-.128*v));
        if(!lod&&th>.205&&th<1.061&&v>.18&&v<.83&&Math.abs(Math.sin(15*a))>.56)o.keep=false;
        o.c.set(v===0||v===1?rivet:'#9fb5cc').multiplyScalar(1+.11*Math.cos(24*a));
      },{closed:false,flip:true}));
      g.mat('iron','#263653').sphere(0,.229,.053,.122,{sx:.91,sy:.46,sz:.859,seg:n,rings:lod?4:8});
    }
  }
  if(!lod){
    const r=kettle?.14:peak?.132:.143,y=kettle?.232:peak?.187:.185;
    for(let i=0;i<16;i++){
      const a=tau*i/16;
      stud(g,r*Math.sin(a),y,r*Math.cos(a)*(kettle?1:1.096),.006,i%2?cream:gold);
    }
    if(!high)for(let i=0;i<6;i++){
      const a=tau*i/6,at=(d,y)=>[d*Math.sin(a),y,d*Math.cos(a)*(kettle?1:1.09)];
      sweep(g,steel,hide?'#3a211e':silver,[at(.007,peak?.363:.314),at(peak?.068:.067,peak?.34:.289),
        at(peak?.109:.109,peak?.277:.249),at(kettle?.142:.133,kettle?.218:.204)],
        [.005,.006,.004,.005],{seg:5,n:7});
    }
  }
  g.pop();
  if(peak){
    g.mat('iron',silver).beam(V(0,.12,.137),V(0,.202,.14),.019,.016);
    if(lod<2)stud(g,0,.188,.152,.012,gold);
  }
  if(!kettle)for(const s of [-1,1]){
    // Swept cheek pieces and ear bosses.
    const path=[[s*.117,.188,.019],[s*.117,.114,.028],[s*.102,.068,.042],[s*.084,.048,.053]];
    sweep(g,steel,hide?'#533020':'#758fa6',path,[.046,.042,.028,.007],{side:V(s,0,0),flat:.26,seg:lod?4:8,n:lod?4:9});
    if(lod)continue;
    g.mat('iron','#425064').cyl(s*.128,.151,.015,.033,.035,.015,{rz:half,seg:12,y:.151});
    brass(g).torus(s*.134,.151,.015,.031,.006,{ry:half,seg:14,tubeSeg:4});
    stud(g,s*.135,.151,.015,.018,war?gold:silver);
    stud(g,s*.105,.077,.051,.007,cream);
  }
  if(kind==='miner'){
    brass(g).cyl(0,0,0,.038,.04,.04,{y:.238,z:.147,rx:half,seg:n});
    g.mat('glow','#ffd687').sphere(0,.238,.169,.031,{sz:.68,seg:n,rings:lod?4:8});
    if(!lod)brass(g).torus(0,.238,.17,.034,.006,{seg:20,tubeSeg:5});
  }else if(plumed(F)){
    const h=plumeHeight(F);
    brass(g).cyl(0,h-.024,-.026,.033,.042,.058,{seg:n});
    if(!lod)brass(g,cream).torus(0,h+.023,-.026,.034,.005,{seg:12,tubeSeg:4,rx:half});
  }else if(lod<2)stud(g,0,.298,-.04,.022,war?deep:rivet);
}

export function headdress(g,F,lod){
  if(['sallet','nasal','kettle','leather'].includes(F.hat))helmet(g,F,lod);
  else softHat(g,F,lod);
}
