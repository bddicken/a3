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

// A few metres of beach. Small chips of quartz, shell, rust and slate
// collect in patches on a bed of very fine sand. R and G store surface
// slope, B the light or dark grains, A the mineral tint. Generate periodic
// detail once and let texture mips filter it on the way out to the map.
export function sand(size=512){
  const rng=mulberry32(270811),patch=lattice(7,rng),ridge=lattice(27,rng),pore=lattice(154,rng);
  const height=new Float32Array(size*size);
  const pixels=Buffer.alloc(size*size*4);
  const index=(x,y)=>((y+size)%size)*size+(x+size)%size;
  for(let y=0,k=0;y<size;y++)for(let x=0;x<size;x++,k++){
    const u=x/size,v=y/size;
    const line=ridge(u,v)-.5,fine=pore(u,v)-.5;
    const grit=(rng()+rng()-1)*.177+.135*fine+.048*line;
    height[k]=grit+.394*line;
    pixels[4*k+2]=Math.round(255*clamp(.5+grit+.072*(rng()-.5)));
    pixels[4*k+3]=Math.round(255*clamp(.5+.23*line+.16*fine));
  }
  for(let i=0;i<13900;i++){
    const x=rng()*size,y=rng()*size;
    const amount=patch(x/size,y/size);
    if(rng()>.143+.918*amount)continue;
    const a=rng()*Math.PI,c=Math.cos(a),s=Math.sin(a);
    const r=.69+(.613+amount)*3.73*rng()**6;
    const narrow=.309+.677*rng(),col=rng();
    const tint=col<.19?.975:col<.422?.086:.5;
    const value=col<.284?.082:col<.602?.87:.201+.604*rng();
    const bump=r*(.19+.43*rng());
    for(let j=Math.floor(y-r);j<=y+r;j++)for(let l=Math.floor(x-r);l<=x+r;l++){
      const dx=l-x,dy=j-y,u=(dx*c+dy*s)/r,v=(dy*c-dx*s)/(r*narrow);
      const d=u*u+v*v;
      if(d>1)continue;
      const k=index(l,j),cover=fade(clamp((1-d)*2.8));
      height[k]+=bump*(1-d);
      pixels[4*k+2]+=(value*255-pixels[4*k+2])*cover;
      pixels[4*k+3]+=(tint*255-pixels[4*k+3])*cover;
    }
  }
  const slope=(u,v)=>Math.round(255*clamp(.5+.57*(height[u]-height[v])));
  for(let y=0,k=0;y<size;y++)for(let x=0;x<size;x++,k+=4){
    pixels[k]=slope(index(x-1,y),index(x+1,y));
    pixels[k+1]=slope(index(x,y-1),index(x,y+1));
  }
  return pixels;
}
