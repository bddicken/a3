// Render the actual building and cargo models to oversampled, transparent
// miniature icons at bake time. No thumbnail camera cost during gameplay.
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {Euler,Quaternion,Vector3} from 'three';
import {BUILDINGS,RES,SOLDIERS} from '../../src/world.js';
import {HULLS} from '../../src/hulls.js';
import {catalogue} from './register.mjs';
const dir=fileURLToPath(new URL('../Assets/Resources/Baked/',import.meta.url));
mkdirSync(dir+'Icons',{recursive:true});
execFileSync('sips',['-s','format','png','-Z','256',fileURLToPath(new URL('../../public/emblem.svg',import.meta.url)),'--out',dir+'Icons/crest.png']);
function png(name,size,rgba){
  function word(i){const b=Buffer.alloc(4);b.writeUInt32BE(i);return b;}
  function chunk(id,bytes){
    const all=Buffer.concat([Buffer.from(id),bytes]);
    return Buffer.concat([word(bytes.length),all,word(crc32(all))]);
  }
  const data=Buffer.alloc((4*size+1)*size);
  for(let y=0;y<size;y++)rgba.copy(data,(size*4+1)*y+1,y*size*4,(y+1)*size*4);
  writeFileSync(dir+'Icons/'+name+'.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(size),word(size),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]));
}
const palette={roofTile:[.97,.46,.21],shingle:[.91,.81,.75],thatch:[.9,.64,.33],glass:[1,.73,.32],
  rock:[1,.97,.88],sea:[1,.68,1.09],grass:[.69,.74,.48],soil:[.86,.61,.42]};
const size=144,ss=3,n=ss*size;
function paint(name,file=name){
  const buf=readFileSync(dir+name+'.bytes');
  let cursor=4+buf.readUInt32LE(0);
  const model=JSON.parse(buf.subarray(4,cursor));
  // The head-and-shoulders portraits use the same rig in its first idle pose.
  const poses=cursor+model.entries.reduce((sum,p)=>sum+p.count*(p.skin?48:36)+4*(p.indices||0),0);
  const joints=Array.from({length:model.clips?.length?model.bones:0},(_,i)=>{
    const a=Array.from({length:10},(_,j)=>buf.readFloatLE(poses+(10*i+j)*4));
    return {p:new Vector3(...a),q:new Quaternion(...a.slice(3)),scale:new Vector3(...a.slice(7))};
  });
  // A ship is turned to show her side, under full sail with her colours
  // streaming aft. Her yards, sails and flags each hang from a point of theirs.
  const ship=model.rig&&new Quaternion().setFromEuler(new Euler(0,-.72,0));
  const hung=(what,i)=>{
    if(what==='wheel')return {at:model.spin[i].at};
    if(what==='cloth')return {at:model.flags[i].at,turn:new Quaternion().setFromEuler(new Euler(0,1.9,0))};
    if(what!=='yard'&&what!=='sail')return {at:[0,0,0]};
    const {at,cut,turn,tilt,free}=model.rig[i],square=cut==='square';
    return {at,belly:what==='sail'?.95:1,
      turn:new Quaternion().setFromEuler(new Euler(0,turn+free*(square?.95:-.45),0)).multiply(new Quaternion().setFromEuler(new Euler(0,0,tilt)))};
  };
  const tris=[];
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const part of model.entries){
    const {count,key,label,indices=0}=part;
    const start=cursor;
    const stride=part.skin?44:32;
    cursor+=(stride+4)*count+4*indices;
    const [,what,nth]=label.match(/^(main|wheel|yard|sail|cloth)(\d*)$/)||[];
    if(!what)continue;
    const {at:[dx,dy,dz],turn,belly=1}=hung(what,nth);
    const points=[];
    for(let i=0;i<count;i++){
      const p=start+i*stride,c=start+count*stride+i*4;
      const normal=new Vector3(buf.readFloatLE(p+12),buf.readFloatLE(p+16),-buf.readFloatLE(p+20));
      const spot=new Vector3(buf.readFloatLE(p),buf.readFloatLE(p+4),-buf.readFloatLE(p+8)*belly);
      if(turn){spot.applyQuaternion(turn);normal.applyQuaternion(turn);}
      spot.add(new Vector3(dx,dy,dz));
      if(ship){spot.applyQuaternion(ship);normal.applyQuaternion(ship);}
      let {x,y,z}=spot;
      if(part.skin&&joints.length){
        const xyz=new Vector3();
        for(let k=0;k<4;k++){
          const weight=buf.readUInt16LE(p+36+2*k)/65535;
          if(!weight)continue;
          const joint=joints[buf[p+32+k]];
          xyz.addScaledVector(new Vector3(x,y,-z).multiply(joint.scale).applyQuaternion(joint.q).add(joint.p),weight);
        }
        x=xyz.x;y=xyz.y;z=-xyz.z;
      }
      const sx=part.skin?.948*x-.318*z:.887*x-.462*z,sy=part.skin?-y:-.901*y+.434*(.887*z+.462*x),depth=part.skin?.948*z+.318*x:.434*y+.901*(.887*z+.462*x);
      const light=.73+.57*Math.max(-.38,-.46*normal.x+.79*normal.y+.4*normal.z);
      const tint=palette[key]||[1,1,1];
      points.push([sx,sy,depth,...tint.map((m,j)=>Math.min(255,m*buf[c+j]*light*1.18))]);
      x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);
    }
    const at=i=>points[indices?buf.readUInt32LE(cursor-4*(indices-i)):i];
    for(let i=0;i<(indices||count);i+=3)tris.push([at(i),at(i+1),at(i+2)]);
  }
  if(name.startsWith('dragon')){
    x0=-1.738;x1=.098;y0=-1.52;y1=.316;
  }else if(joints.length&&!name.startsWith('folk_horse')){
    const rider=/knight|scout/.test(name);
    x0=-.145;x1=.145;
    y0=rider?-.835:-.558;y1=y0+.336;
  }
  const scale=(n-26)/Math.max(x1-x0,y1-y0),depths=new Float32Array(n*n).fill(-Infinity);
  const pixels=Buffer.alloc(4*n*n);
  for(const [a,b,c] of tris){
    const x=(a[0]-(x1+x0)/2)*scale+n/2,y=(a[1]-(y1+y0)/2)*scale+n/2;
    const bx=(b[0]-a[0])*scale,by=(b[1]-a[1])*scale,cx=(c[0]-a[0])*scale,cy=(c[1]-a[1])*scale;
    const d=bx*cy-by*cx;if(Math.abs(d)<.00001)continue;
    for(let j=Math.max(0,Math.ceil(y+Math.min(0,by,cy)));j<n&&j<=y+Math.max(0,by,cy);j++)
      for(let i=Math.max(0,Math.ceil(x+Math.min(0,bx,cx)));i<n&&i<=x+Math.max(0,bx,cx);i++){
        const u=((i-x)*cy-(j-y)*cx)/d,v=((j-y)*bx-(i-x)*by)/d;
        if(u<0||v<0||u+v>1)continue;
        const k=j*n+i,z=a[2]*(1-u-v)+b[2]*u+c[2]*v;
        if(z<depths[k])continue;
        depths[k]=z;
        for(let m=0;m<3;m++)pixels[4*k+m]=a[3+m]*(1-u-v)+b[3+m]*u+c[3+m]*v;
        pixels[4*k+3]=255;
      }
  }
  const result=Buffer.alloc(size*size*4);
  for(let i=0;i<size*size;i++){
    const offset=(Math.floor(i/size)*n+i%size)*ss;
    let r=0,g=0,b=0,m=0;
    for(let j=0;j<ss*ss;j++){
      const p=4*(offset+Math.floor(j/ss)*n+j%ss);
      if(!pixels[p+3])continue;
      r+=pixels[p];g+=pixels[p+1];b+=pixels[p+2];m++;
    }
    if(m)result.set([r/m,g/m,b/m,255*m/(ss*ss)],i*4);
  }
  png(file,size,result);
}
for(const team of [0,1])paint('dragon'+team,'folk_dragon'+team);
for(const team of [0,1])for(const kind of Object.keys(HULLS))paint((team?'foe_':'')+kind,'folk_'+kind+team);
for(const key of [...Object.keys(BUILDINGS),'catapult','ram','road',...RES.map(k=>'load_'+k)]){
  if(key==='load_horse')paint('folk_horse0',key);
  else paint(key);
}
for(const {items} of await catalogue())for(const {icon} of items){
  if(!icon.startsWith('folk_')&&!icon.startsWith('load_')&&!BUILDINGS[icon]&&icon!=='catapult'&&icon!=='ram')
    paint(icon);
}

for(const file of (await import('node:fs')).readdirSync(dir)){
  if(/^folk_[a-z]+0\.bytes$/.test(file)){
    const kind=file.slice(5,-7);
    paint('folk_'+kind+'0');
    if(SOLDIERS[kind])paint('folk_'+kind+'1');
  }
}
