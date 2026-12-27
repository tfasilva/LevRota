const assert=require('assert');
const R=require('../js/rota-core.js');
let total=0,pass=0;
function t(nome,fn){total++;try{fn();pass++;console.log('ok -',nome);}catch(e){console.log('FALHOU -',nome,e.message);}}
const start={lat:-20.44,lng:-54.64};
const stops=[
 {id:'a',address:'Longe',lat:-20.50,lng:-54.70,priority:1,status:'pendente',packages:2},
 {id:'b',address:'Perto',lat:-20.445,lng:-54.645,priority:1,status:'pendente',packages:1},
 {id:'c',address:'Meio',lat:-20.47,lng:-54.67,priority:1,status:'pendente',packages:3},
 {id:'d',address:'Sem ponto',lat:null,lng:null,priority:1,status:'pendente',packages:1}];
t('otimiza do mais perto e mantém sem-ponto no fim',()=>{
  const o=R.optimize(start,stops,{});
  assert.strictEqual(o[0].id,'b');assert.strictEqual(o[o.length-1].id,'d');});
t('prioridade alta vem antes mesmo longe',()=>{
  const s=stops.map(x=>({...x}));s[0].priority=0;
  assert.strictEqual(R.optimize(start,s,{})[0].id,'a');});
t('resumo: km total, feito, falta, pacotes e tempo',()=>{
  const s=stops.slice(0,3).map(x=>({...x}));s[0].status='entregue';
  const r=R.summarize(start,s,{roadFactor:1.3,speedKmh:30,stopMinutes:3});
  assert.ok(r.totalKm>0&&r.doneKm>0&&r.remainingKm>0);
  assert.strictEqual(r.pending,2);assert.strictEqual(r.packages,6);assert.strictEqual(r.packagesDone,2);
  assert.ok(r.remainMin>6);assert.ok(r.eta>Date.now());});
t('100 paradas otimizam sem travar e sem perder nenhuma',()=>{
  const muitas=Array.from({length:100},(_,i)=>({id:String(i),address:'Rua '+i,
    lat:-20.44+((i*37)%50)/500,lng:-54.64+((i*53)%50)/500,priority:1,status:'pendente',packages:1}));
  const ini=Date.now();const o=R.optimize(start,muitas,{});
  assert.strictEqual(o.length,100);assert.strictEqual(new Set(o.map(x=>x.id)).size,100);
  assert.ok(Date.now()-ini<5000,'demorou '+(Date.now()-ini)+'ms');});
t('importa lista com nome; endereço; telefone; pacotes',()=>{
  const l=R.parseImport('Maria; Rua das Flores, 123, Centro; 67999998888; 2\nAv. Brasil, 900\n-20.44, -54.64');
  assert.strictEqual(l.length,3);assert.strictEqual(l[0].name,'Maria');
  assert.ok(l[0].address.includes('Flores'));assert.strictEqual(l[0].packages,2);
  assert.strictEqual(l[2].lat,-20.44);});
t('coordena de link do Maps',()=>{
  assert.deepStrictEqual(R.parseCoords('https://maps/@-20.4428,-54.6464,17z'),{lat:-20.4428,lng:-54.6464});});
t('formatos km e tempo',()=>{
  assert.strictEqual(R.fmtKm(0.45),'450 m');assert.strictEqual(R.fmtMin(75),'1h15');});

t('grupo pequeno: ordem exata igual à força bruta (com e sem volta)',()=>{
  let seed=42;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
  const paradas=Array.from({length:8},(_,i)=>({id:String(i),lat:-20.44+(rnd()-.5)*.2,lng:-54.64+(rnd()-.5)*.2,priority:1,status:'pendente',packages:1}));
  const brute=ret=>{let best=Infinity;const a=paradas.slice();
    (function perm(l){if(l===a.length){const pts=[start,...a];if(ret)pts.push(start);
      best=Math.min(best,R.routeKm(pts,1.3).total);return;}
      for(let i=l;i<a.length;i++){[a[l],a[i]]=[a[i],a[l]];perm(l+1);[a[l],a[i]]=[a[i],a[l]];}})(0);
    return best;};
  for(const ret of [false,true]){
    const o=R.optimize(start,paradas,{returnToStart:ret});
    const pts=[start,...o];if(ret)pts.push(start);
    assert.ok(Math.abs(R.routeKm(pts,1.3).total-brute(ret))<1e-9,'volta='+ret);
  }});
t('nunca pior que a ordem atual e respeita prioridade com volta',()=>{
  let seed=99;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
  const paradas=Array.from({length:60},(_,i)=>({id:String(i),lat:-20.44+(rnd()-.5)*.25,lng:-54.64+(rnd()-.5)*.25,
    priority:i<5?0:1,status:'pendente',packages:1}));
  const antes=R.routeKm([start,...paradas,start],1.3).total;
  const o=R.optimize(start,paradas,{returnToStart:true});
  assert.strictEqual(new Set(o.map(x=>x.id)).size,60);
  assert.ok(o.slice(0,5).every(x=>x.priority===0),'alta primeiro');
  assert.ok(R.routeKm([start,...o,start],1.3).total<antes,'melhorou');});

console.log(`\n${total} testes no total, ${pass} passando, ${total-pass} falhando`);
process.exit(pass===total?0:1);
