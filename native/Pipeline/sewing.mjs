// Shared geometry for faces, cloth, feather quills and tack. A sweep has a
// continuously transported frame, so the cross section never flips at a bend.
import {CatmullRomCurve3,Color} from 'three';
import {V} from '../../src/geo.js';
import {surface} from '../../src/physique.js';
export const tau=Math.PI*2,half=Math.PI/2;
export const cream='#ffefc6',gold='#f6b845',ink='#281428',silver='#c6d2d4',wine='#ae2637';
export const brass=(g,c=gold)=>g.mat('brass',c);
export const cloth=(g,c)=>g.mat('wool',c);
export const tint=(hex,k)=>'#'+new Color(hex).multiplyScalar(k).getHexString();
export function stud(g,x,y,z,r,c=gold,n=7,sz=.82){
  brass(g,c).sphere(x,y,z,r,{seg:n,rings:4,sz});
}
export const pearl=(g,y,r,w,c=gold,sz=1,n=20)=>brass(g,c).torus(0,y,0,r,w,{rx:half,sy:sz,seg:n,tubeSeg:5});
export function sweep(g,key,col,points,radii,{flat=1,seg=7,n=points.length*2,shade=.74,side=V(0,0,1),veer=0}={}){
  const curve=new CatmullRomCurve3(points.map(p=>p.isVector3?p:V(...p)));
  const ct=new Color(col),f=new Array(n+1);
  // side is the normal to the piece for a flattened section.
  let b=side.clone().normalize();
  for(let j=0;j<=n;j++){
    const t=j/n,dir=curve.getTangent(t);
    if(Math.abs(dir.dot(b))>.99999)b=Math.abs(dir.y)<.9?V(0,1,0):V(1,0,0);
    const a=b.clone().cross(dir).normalize();
    b=dir.clone().cross(a).normalize();
    if(veer){a.applyAxisAngle(dir,veer/n);b.applyAxisAngle(dir,veer/n);}
    const x=t*(radii.length-1),i=Math.min(radii.length-2,Math.floor(x));
    f[j]={p:curve.getPoint(t),a,b,r:radii[i]+(radii[i+1]-radii[i])*(x-i)};
  }
  g.raw(key,surface(seg,n,(u,v,o)=>{
    const {p,a,b,r}=f[Math.round(v*n)],th=u*tau;
    o.p.copy(p).addScaledVector(a,r*Math.cos(th)).addScaledVector(b,flat*r*Math.sin(th));
    o.c.copy(ct).multiplyScalar((shade+(1-shade)*Math.sin(v*2.42))*(1+.105*Math.cos(th*3.01)));
  },{flip:true}));
}
// Section through a shaped and fluted hood or piece of plate. Each course is
// [y, radius, depth, x offset, z offset, tilt, pleat amplitude, value].
export function profile(g,key,col,rows,n=26,pleats=9,shape=null){
  const base=new Color(col);
  g.raw(key,surface(n,rows.length-1,(u,v,o)=>{
    const [y,r,d=r,dx=0,dz=0,slope=0,fold=0,value=1]=rows[Math.round(v*(rows.length-1))];
    const a=u*tau,pleat=Math.cos(a*pleats+v),s=Math.sin(a),c=Math.cos(a);
    o.p.set(dx+(r+fold*pleat)*s,y+s*slope,dz+(d+fold*pleat)*c);
    o.c.copy(base).multiplyScalar(value*(1+pleat*fold*18));
    shape?.(o,a,v);
  },{flip:true,uv:[3,1]}));
}
