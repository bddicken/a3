// Four continuous scales of entrained air. The holes in each sheet come
// from a distorted periodic Voronoi diagram. Baking near and far detail
// together lets the GPU filter it at the map camera's pixel footprint.
import {mulberry32} from '../../src/noise.js';

const clamp=f=>Math.max(0,Math.min(f,1));
const fade=f=>f*f*(3-2*f);
function lattice(n,random){
  const v=Float32Array.from({length:n*n},random);
  const wrap=i=>(i%n+n)%n;
  return (x,y)=>{
    const u=x*n,w=y*n,a=Math.floor(u),b=Math.floor(w);
    const i=wrap(a),j=wrap(a+1),k=wrap(b)*n,l=wrap(b+1)*n;
    const f=fade(u-a),t=fade(w-b);
    return (v[k+i]*(1-f)+v[k+j]*f)*(1-t)+(v[l+i]*(1-f)+v[l+j]*f)*t;
  };
}
function bubbles(n,random){
  const seed=Float32Array.from({length:3*n*n},random);
  return (u,v)=>{
    const x=u*n,y=v*n;
    let near=4,second=4,threshold=0;
    for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++)for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){
      const k=3*(((j+n)%n)*n+(i+n)%n);
      const a=x-i-.04-.92*seed[k],b=y-j-.04-.92*seed[k+1];
      const d=a*a+b*b;
      if(d<near){second=near;near=d;threshold=seed[k+2];}
      else if(d<second)second=d;
    }
    const r=Math.sqrt(near),delta=Math.sqrt(second)-r;
    const wall=1-fade(clamp((delta-.021)/.219));
    const holes=fade(clamp((r-.078-threshold*.342)*4.67));
    return clamp((.123+.877*holes)*(.328+wall*.672)+.123*wall);
  };
}
export function spume(size=512){
  const rnd=mulberry32(79511);
  const warp=lattice(6,rnd),curl=lattice(15,rnd),film=lattice(29,rnd),
        scatter=lattice(65,rnd),grain=lattice(151,rnd);
  const large=bubbles(12,rnd),small=bubbles(34,rnd),beads=bubbles(79,rnd);
  const pixels=Buffer.alloc(size*size*4);
  for(let j=0,k=0;j<size;j++)for(let i=0;i<size;i++,k+=4){
    const u=(i+.5)/size,v=(j+.5)/size;
    const x=u+.082*(warp(u,v)-.5)+.029*(curl(u,v)-.5)+.007*(scatter(u,v)-.5);
    const y=v+.074*(warp(u+.213,v-.378)-.5)+.032*(curl(u-.126,v+.312)-.5)+.0053*(film(u,v)-.5);
    const a=large(x,y),b=small(x,y),c=beads(x,y);
    const fine=grain(x,y),broken=scatter(x,y);
    const mask=.395*warp(x,y)+.312*curl(x,y)+.17*film(x,y)+.079*broken+.044*fine;
    pixels[k]=255*clamp(.78*a+.19*b+.23*c);
    pixels[k+1]=255*clamp(.41*b+.63*c+.263*fine);
    pixels[k+2]=255*clamp(.5+1.556*(mask-.5));
    pixels[k+3]=255*clamp(.43+2.1*(.58*broken+.42*fine-.5));
  }
  return pixels;
}
