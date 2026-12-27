const assert=require('assert');
const M=require('../js/mapa.js');
let total=0,pass=0;
function t(nome,fn){total++;try{fn();pass++;console.log('ok -',nome);}catch(e){console.log('FALHOU -',nome,e.message);}}
t('projetar e desprojetar voltam ao mesmo ponto',()=>{
  const p={lat:-20.4428,lng:-54.6464};
  [3,10,14,17,19].forEach(z=>{
    const xy=M.projetar(p.lat,p.lng,z),volta=M.desprojetar(xy.x,xy.y,z);
    assert.ok(Math.abs(volta.lat-p.lat)<1e-6&&Math.abs(volta.lng-p.lng)<1e-6,'zoom '+z);});});
t('zoom maior afasta os pontos na tela',()=>{
  const a={lat:-20.44,lng:-54.64},b={lat:-20.45,lng:-54.65};
  const d=z=>{const pa=M.projetar(a.lat,a.lng,z),pb=M.projetar(b.lat,b.lng,z);
    return Math.hypot(pa.x-pb.x,pa.y-pb.y);};
  assert.ok(d(16)>d(14)*3.9&&d(14)>d(12)*3.9);});
t('enquadra 100 paradas numa tela de celular',()=>{
  const pts=Array.from({length:100},(_,i)=>({lat:-20.44+((i*37)%50)/500,lng:-54.64+((i*53)%50)/500}));
  const z=M.zoomParaCaber(pts,390,700);
  const ps=pts.map(p=>M.projetar(p.lat,p.lng,z));
  const xs=ps.map(p=>p.x),ys=ps.map(p=>p.y);
  assert.ok(Math.max(...xs)-Math.min(...xs)<=390-112,'largura estourou no zoom '+z);
  assert.ok(Math.max(...ys)-Math.min(...ys)<=700-112,'altura estourou no zoom '+z);
  assert.ok(z>=10&&z<=17,'zoom fora do esperado: '+z);});
t('um ponto só aproxima; nenhum ponto usa zoom padrão',()=>{
  assert.strictEqual(M.zoomParaCaber([{lat:-20.44,lng:-54.64}],390,700),16);
  assert.strictEqual(M.zoomParaCaber([],390,700),13);});
t('latitude extrema não quebra a projeção',()=>{
  const xy=M.projetar(89,0,10);assert.ok(isFinite(xy.x)&&isFinite(xy.y));});
console.log(`\n${total} testes no total, ${pass} passando, ${total-pass} falhando`);
process.exit(pass===total?0:1);
