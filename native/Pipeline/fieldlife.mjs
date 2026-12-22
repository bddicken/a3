// At ground level the spring hares and hens have separate hips, head, feet
// and ear/wing pivots. One coloured submesh per moving piece.
import {Geo,V} from '../../src/geo.js';

const butter='#ffefc6',brown='#875236',copper='#cf733b',oak='#412627',ink='#201a29';
function piece(palette,draw){
  const g=new Geo(424+palette.length);
  const ball=(color,x,y,z,s,opts={})=>g.mat('fur',color).sphere(x,y,z,s,{seg:9,rings:6,...opts});
  draw(g,ball);
  return g.build();
}
function hare(fur){
  const body=piece(fur,(g,ball)=>{
    ball(fur,0,.019,-.011,.089,{sz:1.32,sy:.917,rx:-.092});
    ball('#ead2af',0,-.015,.033,.061,{sz:1.2,sy:.839});
    for(const s of [-1,1]){
      ball(fur,s*.054,-.004,-.048,.056,{sz:1.316,sy:1.319,sx:.72,rx:-.323});
      ball(butter,s*.042,-.029,.068,.023,{sy:1.789,rx:-.553});
    }
    ball('#ffefdf',0,.048,-.136,.037);
  });
  const head=piece(fur,(g,ball)=>{
    ball(fur,0,.003,0,.069,{sy:1.087,sz:1.047});
    for(const k of [-1,1]){
      ball(butter,.021*k,-.018,.054,.033,{sy:.845});
      ball(ink,.046*k,.021,.046,.014,{sy:1.192});
      ball('#fff8df',.05*k,.027,.056,.0048);
      for(const j of [-1,1])g.mat('fur','#edd6ab').rod(V(.032*k,-.015,.081),V(.102*k,-.012+.014*j,.101),.0019,.0006,{seg:3});
    }
    ball('#b54935',0,-.009,.084,.011,{sx:1.16,sy:.719});
  });
  const ear=piece(fur,(g,ball)=>{
    ball(fur,0,.053,-.018,.026,{sy:3.314,sz:.56,rx:-.242});
    ball('#ed9479',0,.061,-.006,.017,{sy:3.798,sz:.35,rx:-.239});
    ball(oak,0,.126,-.036,.013,{sy:1.37,sz:.616,rx:-.229});
  });
  const foot=piece(fur,(g,ball)=>{
    ball(fur,0,-.022,0,.019,{sy:1.81,rx:.157});
    ball(butter,0,-.047,.033,.023,{sz:2.046,sy:.562});
  });
  return {main:body,ear,head,foot};
}
function hen(fur){
  const body=piece(fur,(g,ball)=>{
    ball(fur,0,.007,-.025,.082,{sz:1.333,sy:1.054,rx:-.164});
    ball(copper,0,.055,.058,.056,{sy:1.427,rx:.27});
    for(let j=-2;j<=2;j++){
      ball(j%2===0?'#124743':'#143342',j*.016,.076,-.121,.037,{sy:2.191,sz:.6,rx:-.56+.072*j,rz:-j*.126});
    }
  });
  const head=piece(fur,(g,ball)=>{
    ball(fur,0,0,0,.052);
    for(const k of [-1,1]){
      ball(butter,.036*k,.009,.024,.016);
      ball(ink,.043*k,.012,.03,.009);
      ball('#b8212c',k*.011,-.031,.038,.014,{sy:1.66});
    }
    for(let j=0;j<3;j++)ball('#da2e23',0,.052+.009*(j%2),-.027+.027*j,.022,{sy:1.414,sx:.736});
    g.mat('fur','#ffb72e').rod(V(0,.001,.039),V(0,-.011,.096),.022,.002,{seg:6});
  });
  const ear=piece(fur,(g,ball)=>{
    ball(fur,0,0,-.027,.051,{sx:.425,sz:1.604});
    for(let j=-1;j<=1;j++)ball(j===1?butter:copper,-.001,j*.017,-.065,.024,{sx:.885,sz:2.092,rx:j*.245});
  });
  const foot=piece(fur,(g,ball)=>{
    g.mat('fur','#f3a939').rod(V(0,0,0),V(0,-.067,.017),.009,.007,{seg:6});
    for(let j=-1;j<=1;j++)g.rod(V(0,-.067,.017),V(.016*j,-.069,.052),.006,.003,{seg:4});
  });
  return {main:body,head,ear,foot};
}
// A little shore runner. Separate folded primaries can flick apart for
// balance, and the black-tipped bill can reach the sand between its toes.
function sandpiper(cap,mantle){
  const breast='#fff4d8',white='#fff9ee',wingtip='#302839',bill='#241b1e';
  const main=piece(cap,(g,ball)=>{
    ball(breast,0,-.002,0,.062,{seg:16,rings:11,sz:1.68,sy:.963,rx:.153});
    ball(mantle,0,.019,-.031,.055,{seg:13,rings:8,sz:1.878,sy:.777,rx:.142});
    ball(breast,0,.028,.062,.046,{sy:1.361,sz:.939,rx:.332});
    for(let i=-2;i<=2;i++){
      const end=V(i*.016,.043-Math.abs(i)*.005,-.176+Math.abs(i)*.008);
      g.mat('fur',Math.abs(i)===2?white:wingtip).rod(V(i*.009,.016,-.043),end,.017,.006,{seg:6});
    }
    for(const s of [-1,1]){
      for(let i=0;i<6;i++)ball(i%3?mantle:cap,s*(.012+i*.005),-.007+i*.006,.098-i*.0029,.0038,
        {sz:.645,sy:1.94,rz:-s*(.12+.061*i),rings:4,seg:6});
    }
  });
  const head=piece(cap,(g,ball)=>{
    ball(breast,0,0,.009,.048,{seg:14,rings:9,sz:1.126});
    ball(cap,0,.017,.005,.0456,{seg:14,rings:8,sz:1.14,sy:.822});
    for(const s of [-1,1]){
      ball(wingtip,s*.036,.009,.015,.014,{sy:.738,sz:2.85,ry:-s*.16,rx:-.153});
      ball(white,s*.033,.021,.018,.011,{sy:.614,sz:3.15,ry:-s*.212,rx:-.066});
      ball('#e59a46',s*.044,.011,.026,.012);
      ball('#101426',s*.048,.011,.027,.0111);
      ball(white,s*.057,.016,.031,.0037,{rings:4,seg:6});
      for(let j=0;j<3;j++)ball(j===2?butter:mantle,s*(.012+.007*j),.05-.002*j,-.011,.0038,
        {sy:.936,sz:3.139,ry:s*(.13+.041*j),rx:-.29,seg:5,rings:4});
    }
    g.mat('fur','#cb6a31').rod(V(0,.004,.041),V(0,-.001,.08),.012,.006,{seg:7});
    g.mat('fur',bill).rod(V(0,.001,.062),V(0,-.015,.125),.009,.0027,{seg:7});
    g.mat('fur',wingtip).rod(V(0,-.005,.052),V(0,-.014,.119),.006,.002,{seg:6});
  });
  const wing=s=>piece(cap,(g,ball)=>{
    ball(mantle,s*.006,0,-.031,.041,{sx:.526,sy:1.026,sz:2.091,rx:.081,ry:s*.17});
    for(let j=0;j<5;j++){
      const feather=(color,x,y,z,r,length)=>ball(color,s*x,y,z,r,
        {sy:1.17,sx:.533,sz:length,rx:-.224+.113*j,ry:s*.278});
      feather(j===0?white:j%2?'#2e2c3f':'#46414c',.009,.012*j-.023,-.085,.0127,4.81-.247*j);
      feather(j===4?cap:butter,.017,.012*j-.022,-.037,.0145,2.811-.167*j);
      feather(j%2?mantle:cap,.021,.012*j-.021,-.022,.0133,2.617-.141*j);
      feather(butter,.026,.012*j-.022,-.029,.0046,1.47);
      feather(j%2?'#ab6837':mantle,.024,.012*j-.022,-.003,.008,1.344);
    }
  });
  const foot=piece(cap,(g,ball)=>{
    const heel=V(0,-.087,.008);
    g.mat('fur',oak).rod(V(0,0,0),V(0,-.034,-.012),.008,.0046,{seg:6});
    g.mat('fur','#e88836').rod(V(0,-.034,-.012),heel,.0048,.0036,{seg:6});
    ball(copper,0,-.034,-.012,.006);
    for(let j=-1;j<=1;j++)g.mat('fur','#e58c39').rod(heel,V(j*.018,-.089,.033-Math.abs(j)*.005),.004,.0016,{seg:4});
  });
  return {main,head,foot,left:wing(-1),right:wing(1)};
}
export function animals(pack){
  pack('hare',hare(brown));pack('snowshoe',hare('#efdcb6'));
  pack('hen',hen('#fbdfa4'));pack('russet',hen('#b44722'));
  pack('sandpiper',sandpiper('#b5572d','#795238'));
  pack('sandpiperGrey',sandpiper('#aa896a','#625e63'));
}
