// The rider, the horse and the pennants each sway at their own cadence.
// In the close mesh the saddle cloth is quilted and edged with a dagged border.
import {V} from '../../src/geo.js';
import {surface} from '../../src/physique.js';
import {badge} from './regalia.mjs';
import {feather} from './millinery.mjs';
import {tau,half,sweep,profile,brass,cloth,stud,pearl,gold,silver,cream,tint} from './sewing.mjs';
const leather='#43251f',russet='#7c4326',iron='#536580';
const manes=['#261618','#746556','#c89658','#1a1314'];

function body(g,F,lod){
  const {silk,deep,accent,white}=F.house,full=F.kind==='knight';
  const n=lod?10:30;
  const length=full?1.532:1.357;
  for(const s of [-1,1]){
    // Tailor the drape to the barrel. Use fixed phases in world distance
    // from the saddle to put all seams on the very same lay of the cloth.
    const point=(u,v,off=0)=>{
      const z=(full?.689:.599)-length*u;
      const k=Math.cos(u*34+.42),fold=Math.cos(u*17*Math.PI-.51*v);
      const edge=Math.pow(Math.max(0,(Math.abs(z+.087)-.405)/.42),4);
      const r=(full?.372:.334)+.01*Math.sin(u*3.6)-.173*edge;
      const w=.074*Math.pow(1-v,2.44),flare=.065*v*v;
      const fall=full?.751:.468;
      const y=.22-.12*edge*.75-v*fall+.027*k*v+.024*Math.sin(8*u);
      return V(s*(r+flare-w+(fold*.015-.013*k)*v+off),y,z);
    };
    const strip=(mat,col,a,b,h,rows,trim=false)=>{
      g.raw(mat,surface(n,rows,(u,v,o)=>{
        const t=a+v*(b-a);o.p.copy(point(u,t,h));
        const dim=(.869+.106*Math.cos(17*Math.PI*u-.51*t));
        const panel=Math.floor(6*u);
        o.c.set(trim&&panel%2?accent:col).multiplyScalar(dim);
      },{closed:false,flip:s<0,uv:[5,3]}));
    };
    strip('wool',silk,0,1,0,lod?4:9,true);
    strip('wool',deep,.825,1,.008,2);
    strip('brass',gold,.954,1,.011,1);
    if(lod!==2){
      strip('wool',cream,.81,.838,.011,1);
      const count=full?12:10;
      for(let j=0;j<count;j++){
        const a=j/count,b=(j+1)/count,m=(a+b)/2;
        const mid=point(m,1,.012);
        const tip=mid.clone().add(V(.023*s,-(j%2?.076:.113),.006));
        cloth(g,j%2?white:deep).poly([point(a,1,.005),point(b,1,.005),tip]);
        if(!lod){
          stud(g,tip.x,tip.y,tip.z,.012,gold);
          const jewel=point(m,.898,.013);stud(g,jewel.x,jewel.y,jewel.z,.009,white);
        }
      }
    }
    for(const u of [.163,.845]){
      const p=point(u,.49,.032);
      g.push({x:p.x,y:p.y,z:p.z,ry:s*half});
      if(!lod)badge(g,F.enemy,0,0,0,full?.142:.093,false,false);
      else if(lod!==2)brass(g).sphere(0,0,0,.081,{sz:.45,seg:8,rings:4});
      g.pop();
    }
    if(lod)continue;
    // A folded saddlebag with two keepers, a tooled border and buckles.
    g.push({x:s*.366,y:.118,z:-.434,ry:s*half,rx:.12});
    g.mat('leather',leather).sphere(0,0,0,.163,{sx:1.117,sy:.788,sz:.601,seg:16,rings:8});
    g.mat('leather',russet).sphere(0,.046,.035,.142,{sx:1.22,sy:.538,sz:.557,seg:16,rings:7});
    for(const side of [-1,1]){
      const x=side*.091;
      sweep(g,'leather','#3b211b',[[x,-.083,.067],[x,.012,.105],[x,.081,.088],[x,.108,.013]],
        [.016,.019,.014],{flat:.4,seg:6,n:8});
      brass(g).torus(x,.009,.11,.023,.006,{seg:10,tubeSeg:4});
      stud(g,x,-.04,.094,.008,cream);
    }
    g.pop();
  }
  // Breast collar, rosette and parade ribbons.
  if(lod===2)return;
  for(const s of [-1,1]){
    sweep(g,'leather',leather,[[s*.35,.173,.312],[s*.34,.014,.486],[s*.265,-.085,.625],[s*.14,-.159,.712],[0,-.179,.746]],
      [.023,.041,.046,.034],{seg:lod?4:9,n:lod?5:13,flat:.46,side:V(s,0,1)});
    if(!lod)for(let j=0;j<4;j++)stud(g,s*(.086+.073*j),-.158+j*.034,.748-j*j*.017,.017);
  }
  if(!lod)badge(g,F.enemy,0,-.174,.759,.129,true,true);
  for(let i=-1;i<=1;i++){
    sweep(g,'wool',i?white:silk,[[.056*i,-.27,.766],[.09*i,-.333,.754],[.134*i,-.498,.741]],
      [.023,.049,.031,.005],{seg:lod?4:7,n:lod?4:7,flat:.378});
  }
}

function head(g,F,lod){
  const {silk,deep,white,accent}=F.house,full=F.kind==='knight';
  const n=[24,10,6][lod];
  // Use anatomical coordinates on the tilted face for the chanfron and
  // noseband, and the skull joint for the drooping plumes behind the ears.
  g.push({y:.04,z:.075,rx:-.86,s:1.14});
  for(const s of [-1,1]){
    if(!lod){
      const p=V(s*.098,-.067,.027);
      g.mat('enamel','#231314').sphere(p.x,p.y,p.z,.026,{sx:.79,sz:1.19,seg:14,rings:8});
      g.mat('enamel','#70412a').sphere(s*.113,-.066,.038,.016,{sx:.53,sy:1.16,seg:10,rings:6});
      g.mat('enamel','#140e10').sphere(s*.119,-.064,.04,.013,{sx:.33,seg:10,rings:6});
      g.mat('skin','#fff3cb').sphere(s*.123,-.058,.046,.005,{seg:7,rings:5});
      sweep(g,'leather','#231615',[[s*.101,-.069,.052],[s*.116,-.044,.032],[s*.115,-.044,.002],[s*.105,-.058,-.016]],
        [.002,.008,.005,0],{n:8,seg:6});
      g.mat('leather','#281b1a').sphere(s*.043,-.479,.05,.014,{sx:.72,sy:1.29,sz:.86,seg:10,rings:6});
    }
    sweep(g,'leather',leather,[[s*.068,.046,-.005],[s*.101,-.011,-.022],[s*.117,-.127,-.026],
      [s*.091,-.24,-.01],[s*.076,-.362,0],[s*.068,-.451,-.003]], [.014,.017,.013,.014],{n:lod?6:12,side:V(s,0,0),flat:.477,seg:lod?4:7});
    if(lod<2){
      for(const [x,y,z] of [[.102,-.012,-.022],[.116,-.138,-.022],[.082,-.369,0]])
        stud(g,x*s,y,z,.013,gold);
      brass(g).torus(s*.078,-.454,-.004,.028,.006,{ry:s*half,seg:lod?7:15,tubeSeg:4});
      g.push({x:s*.121,y:-.16,z:-.027,ry:s*half});
      if(!lod)badge(g,F.enemy,0,0,0,.029,false,true);
      g.pop();
    }
  }
  g.push({y:-.369,z:-.008});
  g.mat('leather',leather).cyl(0,-.019,0,.081,.078,.04,{seg:n,sz:1.008});
  for(const a of [-1,1])pearl(g,.015*a,.081,.004,gold,1,n);
  g.pop();
  if(full){
    g.raw('iron',surface(lod?4:12,12,(u,v,o)=>{
      const k=u*2-1,f=Math.pow(1-v,.781);
      const w=.035+.057*f*f;
      o.p.set(k*w,.022-.382*v-.043*Math.abs(k)*f,.077+.017*f-.035*k*k*f+.009*Math.cos(k*3.14));
      o.c.set(Math.abs(k)>.83||Math.abs(k)<.096?gold:'#a5bdd5');
    },{closed:false}));
    if(!lod)badge(g,F.enemy,0,-.026,.102,.034,false,true);
  }
  g.pop();
  if(lod===2)return;
  brass(g).cyl(0,.102,-.034,.041,.051,.059,{seg:n});
  for(let i=0;i<(full?3:1);i++){
    const x=i===0?0:i===1?-.072:.072;
    feather(g,[silk,cream,accent][i],[[0,.136,-.033],[x*.38,.24,-.052],[x,.29,-.133],
      [x*1.37,.238,-.213],[x*1.61,.166,-.237]],.052,lod,V(1,0,.4));
  }
}

function mane(g,F,lod){
  const full=F.kind==='knight',tone=manes[(F.vi+(full?1:0))%4],n=[12,7,4][lod];
  // Swept locks at the poll, nearly black at their roots.
  for(let i=0;i<n;i++){
    const t=i/(n-1),y=.59-t*.538,z=.198-.521*t-.083*Math.sin(Math.PI*t);
    const side=i%2?1:-1;
    sweep(g,'leather',tint(tone,1.49-.42*Math.sin(i*1.613)),[[.01*side,y,z+.063],[.039*side,y+.012,z-.052],
      [side*(.067+.069*t),y-.062,z-.079],[side*(.093+.101*t),y-.17+.037*Math.sin(8*t),z-.046]],
      [.024,.064,.044,0],{n:lod?4:9,seg:lod?4:8,side:V(side,0,0),flat:.547});
  }
  if(lod===2)return;
  const {silk,deep}=F.house;
  for(const s of [-1,1]){
    const pts=[[s*.129,.404,.277],[s*.166,.31,.144],[s*.215,.126,.032],[s*.24,.057,-.067]];
    sweep(g,'leather',leather,pts,[.017,.022,.022],{flat:.458,side:V(s,0,0),n:lod?4:8});
    if(!lod){
      for(const p of pts)stud(g,...p,.016,cream);
      g.push({x:.206*s,y:.128,z:.068,ry:s*half});
      badge(g,F.enemy,0,0,0,.064,false,true);
      g.pop();
    }
  }
  if(full){
    for(let i=0;i<4;i++){
      const y=.064+i*.067;
      const r=.213-.014*i,d=.216-.017*i;
      profile(g,'iron',i%2?'#a9bac8':'#8495af',[[y,r,d,0,.011+i*.054],[y+.017,r*.992,d*.99,0,.022+i*.054],
        [y+.081,r*.891,d*.91,0,.066+i*.054]],lod?10:23,7,(o,a)=>{o.p.y-=.034*Math.cos(a);});
      if(!lod)for(let k=-2;k<=2;k++){
        const a=k*.48;
        stud(g,r*Math.sin(a),y+.014-.034*Math.cos(a),.018+i*.054+d*Math.cos(a),.01,gold);
      }
    }
  }
}

export function tack(v,F,lod,attach){
  const h=v.horse;
  attach(h.body,g=>body(g,F,lod));
  attach(h.neck,g=>mane(g,F,lod));
  attach(h.head,g=>head(g,F,lod));
  if(lod===2)return;
  const full=F.kind==='knight',tone=manes[(F.vi+(full?1:0))%4];
  attach(h.tail,g=>{
    for(let i=-3;i<=3;i++){
      const x=i*.028;
      sweep(g,'leather',tint(tone,1.086+.39*Math.cos(i*5)),[[0,.042,-.074],[x,-.155,-.31],[x*1.02,-.511,-.37+.055*Math.cos(i*3)],
        [x*1.29,-.811,-.299],[x,-1.022+.058*Math.sin(i),-.142]],
        [.026,.055,.043,.023,.002],{seg:lod?4:8,n:lod?5:14});
    }
  });
  if(lod)return;
  for(const [j,leg] of h.legs.entries()){
    const s=j>1?-1:1;
    attach(leg.lo,g=>{
      const r=j%2?.062:.067;
      g.mat('leather',russet).cyl(0,-.29,0,r+.008,r,.119,{seg:12});
      for(const y of [-.275,-.183])pearl(g,y,r+.005,.007,cream,1,12);
      stud(g,s*r,-.23,0,.021,gold);
    });
  }
}

// The stirrup iron travels with the boot. Its stepped tread cradles the
// sole while the cheek strap vanishes behind the cuff of the greave.
export function stirrup(g,lod,s){
  const n=lod?5:8;
  for(const sign of [-1,1]){
    const a=V(.079*sign,-.088,.104),b=V(.069*sign,.058,.081),c=V(.029*sign,.104,.064);
    sweep(g,'iron',silver,[a,b,c],[.012,.013,.01],{n,seg:6});
  }
  g.mat('iron',iron).box(0,-.092,.104,.187,.018,.074);
  g.mat('brass',gold).box(0,-.09,.137,.177,.012,.016);
  g.mat('brass',gold).box(0,.073,.064,.089,.044,.028);
  sweep(g,'leather',leather,[[s*.008,.097,.07],[s*.062,.146,.031],[s*.064,.246,-.024],[s*.015,.345,-.068]],
    [.021,.019,.02,.021],{n,seg:5,flat:.62,side:V(1,0,0)});
  if(!lod){
    g.mat('brass',gold).torus(s*.075,.203,.008,.022,.006,{ry:half,seg:9,tubeSeg:4});
    stud(g,s*.077,.159,.028,.008,gold);
  }
}
