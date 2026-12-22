// Match the original icon slots using the desktop model compiler's stills.
const image=(file,cls,n)=>`<img class="${cls}" alt="" width="${n}" height="${n}" src="Icons/${file}.png">`;
export const bIconHtml=k=>image(k,'bpic',44);
export const eIconHtml=k=>image(k,'bpic upic',28);
export const rIconHtml=k=>image('load_'+k,'rpic',20);
export const uIconHtml=(kind,team=0)=>{
  const key=({soldier:'swordsman',worker:'woodcutter'})[kind]||kind;
  return image('folk_'+key+(team||0),'upic',28);
};
