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
export function animals(pack){
  pack('hare',hare(brown));pack('snowshoe',hare('#efdcb6'));
  pack('hen',hen('#fbdfa4'));pack('russet',hen('#b44722'));
}
