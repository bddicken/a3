// Assign whole solids to each lift of the scaffold. A normal or UV seam
// splits a mesh vertex, so union corners by position as well as by index.
// Only the stage + lift byte survives in the player's vertex stream.
const pieces=[1,4,3,2,4,3];
export function courses(g,ends){
  const p=g.getAttribute('position'),n=p.count,idx=g.index?.array;
  const parent=new Int32Array(n),tag=new Uint8Array(n),corners=new Map();
  for(let from=0,k=0;k<ends.length;k++){
    if(from===ends[k])continue;
    corners.clear();
    for(let i=from;i<ends[k];i++){
      // 17 signed bits per coordinate, all integer operations exact in JS.
      const id=(Math.round(p.getX(i)*2048)*131072+Math.round(p.getY(i)*2048))*131072+Math.round(p.getZ(i)*2048);
      const prior=corners.get(id);
      if(prior===undefined){corners.set(id,i);parent[i]=i;}else parent[i]=prior;
      tag[i]=k;
    }
    from=ends[k];
  }
  function find(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  }
  const length=idx?idx.length:n;
  for(let j=0;j<length;j+=3){
    const a=idx?idx[j]:j,b=idx?idx[j+1]:j+1,c=idx?idx[j+2]:j+2;
    const root=find(a);parent[find(b)]=root;parent[find(c)]=root;
  }
  const groups=new Map(),series=pieces.map(()=>[]);
  for(let i=0;i<n;i++){
    const key=find(i),y=p.getY(i);
    let v=groups.get(key);
    if(!v){
      groups.set(key,v={min:y,max:y,x:p.getX(i),z:p.getZ(i)});
      series[tag[i]].push(v);
    }
    v.min=Math.min(v.min,y);v.max=Math.max(v.max,y);
  }
  const score=v=>.38*v.min+.62*v.max+.061*v.x-.047*v.z;
  for(let k=0;k<series.length;k++){
    const seq=series[k];
    seq.sort((a,b)=>score(a)-score(b));
    for(let j=0;j<seq.length;j++){
      const step=Math.floor(j*pieces[k]/seq.length);
      seq[j].mark=k*8+step;
    }
  }
  for(let i=0;i<n;i++)tag[i]=groups.get(find(i)).mark;
  return tag;
}
