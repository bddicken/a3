// A periodic set of deep-water swells. Sample several octaves, each carried
// on a different bearing, so the four channels stay continuous through time.
// R and G are the analytical slope. B marks converging crests. A is height.
import {mulberry32} from '../../src/noise.js';

export function spectrum(size=512){
  const TAU=2*Math.PI,rand=mulberry32(56691);
  const n=size*size,accum=new Float32Array(n*4);
  const modes=[];
  for(let x=1;x<=39;x++)for(let z=-28;z<=28;z++){
    const k=Math.hypot(x,z);
    const sigma=.28+k*.009;
    const spread=Math.exp(-.5*Math.pow(Math.atan2(z,x)/sigma,2));
    const energy=Math.pow(7/k,3.84)*Math.exp(-Math.pow(7.92/k,3))*spread;
    if(energy<.00018||rand()>.436)continue;
    const amplitude=Math.sqrt(-Math.log(1-rand())*energy);
    modes.push({x,z,amplitude,phase:rand()*TAU});
  }
  // Integer frequencies keep values and derivatives continuous at the wrap.
  // Tabulate each wave's profile once for all rows of the field.
  const heights=new Float32Array(size),derivatives=new Float32Array(size);
  for(const {x,z,amplitude,phase} of modes){
    for(let i=0;i<size;i++){
      const angle=phase+i*TAU/size;
      heights[i]=Math.cos(angle)*amplitude;
      derivatives[i]=Math.sin(angle)*amplitude;
    }
    for(let row=0,j=0;row<size;row++){
      let cursor=(row*z%size+size)%size;
      for(let col=0;col<size;col++,j+=4){
        const h=heights[cursor],d=derivatives[cursor];
        accum[j]+=d*x;
        accum[j+1]+=d*z;
        accum[j+2]+=h*(x*x+z*z);
        accum[j+3]+=h;
        cursor+=x;if(cursor>=size)cursor-=size;
      }
    }
  }
  const rms=[0,0,0,0];
  for(let i=0;i<accum.length;i++)rms[i%4]+=accum[i]**2;
  for(let k=0;k<4;k++)rms[k]=Math.sqrt(rms[k]/n);
  const bytes=Buffer.alloc(n*4);
  for(let i=0;i<bytes.length;i++){
    const unit=rms[i%4===1?0:i%4];
    bytes[i]=Math.round(Math.min(255,Math.max(0,127.5+accum[i]/unit*41)));
  }
  return bytes;
}
