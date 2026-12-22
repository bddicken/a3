// The old rigs, with new faces. All dimensions are local to the neck, in metres.
// Each head has a mobile jaw, eyebrows, separate irises, and a fitted set of lids.
import {V} from '../../src/geo.js';
import {VILLAGER_KINDS} from '../../src/people.js';
import {makeHead,headSkin,hairShell,beardShell,surface} from '../../src/physique.js';
import {sweep,tint,brass,stud,cream,ink} from './sewing.mjs';

const locks=['#4a271c','#773d24','#b36123','#2d1c1a','#c4aaa0','#872f16','#c18741','#60301c'];
// Beard cut, moustache, and smile are separate family traits. The two armies
// share the same range of faces. The hair colour is independent of livery.
export function features(kind,vi,hat){
  const k=VILLAGER_KINDS.indexOf(kind),m=(k*5+vi*3)%8;
  const hair=locks[(k*3+vi*5+1)%8];
  const cut=['bare','chin','full','bare','jaw','fork','bare','ruff'][m];
  const skin=['#d99168','#e9a879','#ac694a','#cb845f'][vi];
  return {H:makeHead(vi),vi,k,hair,skin,cut,hat,mo:[1,0,2,1,2,1,0,2][m],
    eye:['#38959c','#775537','#6d993a','#4781a0','#b87732'][(vi+k)%5],
    grin:[.7,.38,.96,.49,.66,.92,.59,.78][(vi*2+k)%8],cock:(k+vi)%2?1:-1};
}
const lidColor='#9c5945';
const eyeX=.0375,eyeY=.1362;
const faceInk='#30161a';
function lip(F,u){
  const x=.0335*(2*u-1),s=x/.0335,edge=Math.pow(1-s*s,.73);
  const top=.061+.0087*s*s+.003*F.cock*s+.001*edge;
  const y=top-edge*(.0007+.0117*F.grin),z=.105-.0128*s*s;
  return {s,x,y,top,z,edge};
}
function mouth(g,F,lod){
  const n=lod?6:18;
  const strip=(color,a,b,off)=>{
    g.raw('skin',surface(n,2,(u,v,o)=>{
      const p=lip(F,u);
      o.p.set(p.x,p.top-(a+(b-a)*v)*(p.top-p.y),p.z+off+.001*Math.sin(Math.PI*v));
      o.c.set(color).multiplyScalar(.76+.22*v);
    },{closed:false}));
  };
  strip('#892f27',-.092,1.25,0);
  strip('#5d2621',.006,1,.0007);
  if(F.grin>.49)strip('#ffedcb',.08,.68,.00186);
  if(lod)return;
  const q=Array.from({length:7},(_,i)=>lip(F,(i+1)/8));
  sweep(g,'skin','#df8062',q.map(p=>[p.x,p.y-.0002,p.z-.0009]),[0,.0035,.005,.0035,0],{seg:5});
  for(const s of [-1,1]){
    const p=lip(F,s===1?1:0);
    g.mat('skin','#983f32').sphere(p.x,p.y,p.z,.0026,{sx:.83,sy:1.2,sz:.63,seg:6,rings:4});
  }
}
export function smile(g,F){
  // A dark opening stretches down from the upper lip during a cheer. The jaw
  // and whiskers travel on a separate joint. Hidden on the closed poses.
  for(const [col,a,b,h] of [['#421421',0,1,.003],['#f7e1c0',.018,.245,.0041],['#de6557',.75,.93,.004]]){
    g.raw('skin',surface(16,2,(u,v,o)=>{
      const p=lip(F,u);
      o.p.set(p.x,p.top-.035*p.edge*(a+(b-a)*v),p.z+h);
      o.c.set(col);
    },{closed:false}));
  }
}
export function face(g,F,lod){
  const {H,hair,skin,cut,k,vi,hat}=F;
  const beard=cut!=='bare',coif=['kettle','sallet','nasal'].includes(hat);
  g.raw('skin',headSkin(H,skin,{nu:[56,16,8][lod],nv:[52,14,7][lod],stubble:beard?.2:.38,hairC:hair}));
  g.raw('leather',hairShell(H,hair,hat?'hat':['swept','parted','crop','swept'][k%4],{nu:[44,16,8][lod],nv:[19,6,3][lod]}));
  if(lod!==2)mouth(g,F,lod);
  if(lod===2)return;
  for(const s of [-1,1]){
    const x=s*eyeX,z=H.faceZ(x,eyeY),seg=lod?5:12;
    g.mat('skin',skin).sphere(s*.09,.119,-.005,.02,{sx:.61,sy:1.42,sz:.91,ry:-s*.45,seg,rings:lod?4:7});
    if(!lod){
      g.mat('skin','#a54936').sphere(s*.098,.121,.003,.011,{sx:.48,sy:1.6,sz:.74,ry:-s*.42,seg:9});
      if(!coif&&(s===F.cock||k===14)){
        brass(g).torus(.098*s,.090,.005,.014,.0037,{seg:12,tubeSeg:6,ry:s*.48});
        stud(g,s*.098,.1,.01,.0055,cream);
      }
      // Warm planes on the nose and a flush of freckles across the cheeks.
      for(let j=0;j<(vi===0||k%3===1?5:2);j++){
        const tx=s*(.051+j*.0039),ty=.118-.009*Math.sin(j*2.63+s)-.005;
        g.mat('skin','#ac5341').sphere(tx,ty,H.faceZ(tx,ty)+.0004,.0015+(j%2)*.0005,{sz:.55,seg:5,rings:3});
      }
      g.mat('skin','#873634').sphere(s*.012,.092,.113,.0035,{sz:.62,sx:1.18,seg:7,rings:4});
      if(!coif)for(let i=0;i<4;i++){
        const a=1.24+.47*i;
        const b=V(.086*s*Math.sin(a),.17-.009*i,.097*Math.cos(a));
        const c=V(.096*s*Math.sin(a),.135-.018*i,.11*Math.cos(a)-.016);
        const d=V(.082*s*Math.sin(a),.081-.01*i,.11*Math.cos(a)-.036);
        sweep(g,'leather',tint(hair,1.36-.157*i),[b,c,d],[.007,.021,.017,0],{side:V(s,0,0),flat:.69,n:7});
      }
    }
    // A white sclera held between the lids, with a dark outer ring painted on
    // the iris. The upper lid overlaps the iris, leaving the lower catchlight.
    const pz=z+.002;
    if(lod){
      g.mat('leather',faceInk).sphere(x,eyeY,pz+.01,.011,{sz:.47,seg:6,rings:4});
      continue;
    }
    g.mat('skin','#ffeccb').sphere(x,eyeY,pz,.0147,{sx:1.19,sy:.79,seg,rings:9});
    const ex=x-s*.00045;
    for(const [col,r,d] of [['#2d1612',.0099,.0114],[F.eye,.0086,.0124],['#150d0a',.00643,.0145]])
      g.mat('skin',col).sphere(ex,eyeY+.00035,pz+d,r,{sz:.31,seg,rings:7});
    g.mat('skin','#fffbea').sphere(ex-.0027,eyeY+.0048,pz+.0167,.00247,{seg:6,rings:4});
    for(const top of [true,false]){
      const path=Array.from({length:7},(_,i)=>{
        const u=i/3-1;
        return V(x+s*.0192*u,eyeY+.0009*u+(top?.0092:-.0083)*(1-u*u),pz+.005+.0089*(1-u*u)-.0031*u);
      });
      const bounds=path.map((p,i)=>p.clone().add(V(0,top?.005:-.005,-.002)));
      sweep(g,'skin',top?tint(skin,.82):skin,bounds,[.001,.005,.0068,.006,.001],{n:12});
      sweep(g,'leather',top?faceInk:lidColor,path,[0,.0015,top?.002:.001,.0016,0],{seg:5,n:12});
    }
  }
  g.mat('skin','#dd805c').sphere(0,.102,.1165,.0135,{sx:1.24,sy:.92,sz:.88,seg:lod?6:13,rings:lod?4:9});
  if(!hat){
    for(let i=0;i<7;i++){
      const x=(i-3)*.018;
      sweep(g,'leather',tint(hair,1+(i%3)*.277),[
        [x,.2+.005*Math.cos(i),.081-.42*Math.abs(x)], [x+.02,.234+.004*i,.068],[x+.025,.258+.005*Math.cos(i*1.25),.018],
        [x-.005,.259-.005*i,-.032], [x-.042,.217,-.088]
      ],[.004,.026,.03,.024,0],{n:lod?5:18,side:V(0,1,0),flat:.8,seg:lod?4:8});
    }
  }
  if(!F.mo)return;
  // Hand waxed handlebar whiskers with two distinct curls at the tips.
  for(const s of [-1,1]){
    const f=F.mo===2?1:.68,h=s*F.cock;
    const path=[[s*.0018,.079,.108],[s*.017,.081,.111],[s*.035,.081,.103],
      [s*(.045+.016*f),.079+.002*h,.095],[s*.069*f+.008*s,.081+.011*f,.097],
      [s*(.071*f+.004),.096+.01*f+h*.004,.095]];
    sweep(g,'leather',tint(hair,1.11),path,[.004,.014,.0105,.006,.003,.0001],{seg:lod?4:9,n:lod?5:15,flat:1.2});
    if(!lod)sweep(g,'leather',tint(hair,1.66),path.slice(1,5).map((p,i)=>[p[0],p[1]+.004,p[2]+.013-i*.0022]),[.0001,.002,.0016,0],{seg:4,n:5});
  }
}
export function jaw(g,F,lod){
  const {H,hair,cut}=F;
  if(cut==='bare')return;
  g.raw('leather',beardShell(H,hair,cut==='chin'?'goatee':'full',{nu:[40,14,7][lod],nv:[12,4,2][lod]}));
  const growth={chin:.043,full:.064,jaw:.023,fork:.077,ruff:.049}[cut];
  const n=cut==='chin'?2:lod===2?3:6;
  for(let i=-n;i<=n;i++){
    const t=i/n,a=t*(cut==='chin'?.48:1.36),x=Math.sin(a),z=Math.cos(a);
    const len=(1-.65*t*t)*growth*(1+.1*Math.cos(i*2.5))*(cut==='fork'&&i===0?.58:1);
    const end=.01-len+.033*t*t;
    const dx=(cut==='fork'?.022:.006)*Math.sign(i);
    const side=V(x,0,z);
    const path=[[.085*x,.034+.081*t*t,.081*z],[.085*x,.018+.031*t*t,.081*z],
      [.071*x+dx,.002-len*.55+.043*t*t,.083*z],[.059*x+dx*1.68,end,.078*z+.014]];
    sweep(g,'leather',tint(hair,1.02+.22*Math.cos(i*2.41)),path,[.006,.021,.019,0],
      {n:[8,4,3][lod],flat:.8,seg:lod?4:7,side});
    if(!lod&&i%2===0)sweep(g,'leather',tint(hair,1.62),path.map((p,j)=>V(...p).addScaledVector(side,j===3?.001:.0158)),
      [.001,.0025,0],{seg:4,n:5,side});
  }
}
export function brows(g,F,lod){
  if(lod===2)return;
  for(const s of [-1,1]){
    const high=F.cock*s===1?.003:0;
    sweep(g,'leather',tint(F.hair,.59),[[s*.014,.161,.102],[s*.032,.165+high,.101],[s*.054,.164+high,.087],[s*.07,.152+high,.064]],
      [.004,.0074,.0058,.0004],{n:lod?4:10,seg:lod?4:7,flat:.73});
  }
}
export function blink(g,F){
  for(const s of [-1,1]){
    const x=s*eyeX,z=F.H.faceZ(x,eyeY);
    g.mat('skin',F.skin).sphere(x,eyeY+.0004,z+.0022,.0177,{sx:1.16,sy:1.05,sz:1.03,seg:12,rings:7});
    sweep(g,'leather',faceInk,[[-.017+x,.134,z+.012],[x,.13,z+.02],[x+.017,.134,z+.012]],
      [0,.0014,.0015,0],{n:6,seg:4});
  }
}
