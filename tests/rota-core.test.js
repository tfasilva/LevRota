const assert=require('assert');
const R=require('../js/rota-core.js');
let total=0,pass=0;
function t(nome,fn){total++;try{fn();pass++;
console.log('ok -',nome);}catch(e){console.log('FALHOU -',nome,e.message);}}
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
  assert.strictEqual(R.fmtKm(0.45),'450 m');assert.strictEqual(R.fmtMin(75),'1h15');
  assert.strictEqual(R.fmtKm(1.609344,'milhas'),'1,00 mi');
  assert.strictEqual(R.fmtKm(17,'milhas'),'10,6 mi');
  assert.strictEqual(R.fmtKm(2),'2,00 km');
  const r=R.summarize(null,[{lat:-20.44,lng:-54.64,status:'pendente',packages:1,duracaoMin:10},
    {lat:-20.45,lng:-54.65,status:'pendente',packages:1}],{stopMinutes:2},0);
  assert.ok(r.remainMin>=16&&r.remainMin<17,'duracao individual entra na chegada: '+r.remainMin);});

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

t('arquivo de rota: mesmo endereço uma parada com vários pacotes, Sequence é a ordem do pacote',()=>{
  const rows=[
   ['AT ID','Sequence','Stop','SPX TN','Destination Address','Bairro','City','Zipcode/Postal code','Latitude','Longitude'],
   ['ROTA1','2','10','COD2','Rua B, 20','Centro','Cidade','79000-000','-20.46','-54.62'],
   ['ROTA1','1','10','COD1','Rua B, 20','Centro','Cidade','79000-000','-20.46','-54.62'],
   ['ROTA1','3','12','COD3','Rua C, 30, fundos','Norte','Cidade','79001-000','-20.45','-54.61']];
  const r=R.parseImportRows(rows);
  assert.strictEqual(r.paradas.length,2);assert.strictEqual(r.pacotes,3);assert.strictEqual(r.rotaId,'ROTA1');
  assert.strictEqual(r.paradas[0].paradaOriginal,'10');assert.strictEqual(r.paradas[0].packages,2);
  assert.deepStrictEqual(r.paradas[0].codes,['COD1','COD2']);
  assert.deepStrictEqual(r.paradas.map(x=>x.ordemPacote),[1,3]);
  assert.deepStrictEqual(R.ordensPacote(r.paradas[0]),[1,2]);
  assert.strictEqual(r.paradas[0].enderecoBase,'Rua B, 20');assert.strictEqual(r.paradas[0].bairro,'Centro');
  assert.ok(r.paradas[0].address.includes('Centro')&&r.paradas[0].address.includes('79000-000'));
  assert.strictEqual(r.paradas[0].lat,-20.46);assert.strictEqual(r.paradas[1].lng,-54.61);});
t('ordem do pacote: cabeçalho em português, falhas preservadas e rota antiga lida',()=>{
  const rows=[['Número da ordem do pacote','Endereço','Latitude','Longitude'],
   ['111','Rua C, 30','-20.45','-54.61'],['1','Rua A, 10','-20.44','-54.64'],
   ['4','Rua B, 20','-20.46','-54.62']];
  assert.strictEqual(R.detectarColunas(rows).mapa.sequence,0);
  const r=R.parseImportRows(rows);
  assert.deepStrictEqual(r.paradas.map(x=>x.ordemPacote),[1,4,111]);
  assert.deepStrictEqual(R.ordensPacote({sequencias:[7]}),[7]);
  assert.deepStrictEqual(R.ordensPacote({pedidos:[{sequence:8}]}),[8]);
  assert.deepStrictEqual(R.ordensPacote({ordemPacote:9,sequencias:[9],pedidos:[{sequence:9}]}),[9]);});
t('xlsx: coluna vazia não desloca, entidade e texto inline',()=>{
  const shared='<sst><si><t>Destination Address</t></si><si><t>Latitude</t></si><si><t>Longitude</t></si><si><t>Rua A &amp; B, 10</t></si></sst>';
  const sheet='<worksheet><sheetData>'
   +'<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>'
   +'<row r="2"><c r="A2" t="s"><v>3</v></c><c r="C2"><v>-20.44</v></c><c r="D2" t="inlineStr"><is><t>-54.64</t></is></c></row>'
   +'</sheetData></worksheet>';
  const rows=R.parseXlsxRows(shared,sheet);
  assert.deepStrictEqual(rows[0],['Destination Address','','Latitude','Longitude']);
  const r=R.parseImportRows(rows);
  assert.strictEqual(r.paradas[0].address,'Rua A & B, 10');
  assert.strictEqual(r.paradas[0].lat,-20.44);assert.strictEqual(r.paradas[0].lng,-54.64);});
t('csv de rota com aspas e vírgula no endereço',()=>{
  const csv='Stop,SPX TN,Destination Address,Latitude,Longitude\n'
   +'7,CODX,"Rua das Flores, 123, portaria",-20.44,-54.64\n'
   +'7,CODY,"Rua das Flores, 123, portaria",-20.44,-54.64';
  const r=R.parseImportDetalhado(csv);
  assert.strictEqual(r.paradas.length,1);assert.strictEqual(r.pacotes,2);
  assert.strictEqual(r.paradas[0].packages,2);
  assert.deepStrictEqual(r.paradas[0].codes,['CODX','CODY']);});
t('mapeamento manual: qualquer planilha, usuário indica as colunas',()=>{
  const rows=[['Coluna X','Coluna Y','Coluna Z'],
   ['Rua Um, 1','-20.44','-54.64'],['Rua Dois, 2','-20.45','-54.65']];
  assert.deepStrictEqual(R.detectarColunas(rows).mapa,{});
  const r=R.parseImportRows(rows,{address:0,lat:1,lng:2});
  assert.strictEqual(r.paradas.length,2);assert.strictEqual(r.paradas[1].lat,-20.45);
  assert.strictEqual(R.parseImportRows(rows,{}),null);});


t('rua e número lidos do endereço',()=>{
  assert.deepStrictEqual(R.infoRua({enderecoBase:'Rua das Flores, 123, portaria'}),{rua:'rua das flores',numero:123});
  assert.deepStrictEqual(R.infoRua({address:'Av. Brasil, 900, Centro'}),{rua:'avenida brasil',numero:900});
  assert.strictEqual(R.infoRua({address:'-20.44, -54.64'}).rua,'');});
t('não volta para a mesma rua: ruas paralelas entregues de uma vez',()=>{
  // Duas ruas paralelas com casas desencontradas: pela distância em linha
  // reta o tentador é ziguezaguear entre elas; o certo é fechar uma rua
  // em sentido único e só então passar para a outra.
  const paradas=[];
  for(let i=0;i<10;i++)paradas.push({id:'A'+i,enderecoBase:'Rua Alfa, '+(100+i*100),
    lat:-20.44,lng:-54.64+i*0.0009,priority:1,status:'pendente',packages:1});
  for(let i=0;i<10;i++)paradas.push({id:'B'+i,enderecoBase:'Rua Beta, '+(150+i*100),
    lat:-20.4393,lng:-54.63955+i*0.0009,priority:1,status:'pendente',packages:1});
  const o=R.optimize({lat:-20.44,lng:-54.641},paradas,{});
  assert.strictEqual(o.length,20);assert.strictEqual(new Set(o.map(x=>x.id)).size,20);
  const leitura=R.analisarOrdem({lat:-20.44,lng:-54.641},o,{});
  assert.ok(leitura.revisitasRua<=1,'revisitas='+leitura.revisitasRua);
  for(const letra of ['A','B']){
    const nums=o.filter(x=>x.id[0]===letra).map(x=>R.infoRua(x).numero);
    const sobe=nums.every((n,i)=>i===0||n>nums[i-1]);
    const desce=nums.every((n,i)=>i===0||n<nums[i-1]);
    assert.ok(sobe||desce,letra+' fora de sentido único: '+nums.join(','));}});
t('mesma rua longe é outro trecho, não conta como volta',()=>{
  const seq=[
    {enderecoBase:'Rua Alfa, 100',lat:-20.44,lng:-54.64},
    {enderecoBase:'Rua Beta, 100',lat:-20.445,lng:-54.645},
    {enderecoBase:'Rua Alfa, 9000',lat:-20.47,lng:-54.67}];
  assert.strictEqual(R.analisarOrdem(start,seq,{}).revisitasRua,0);
  const perto=[seq[0],seq[1],{enderecoBase:'Rua Alfa, 200',lat:-20.4405,lng:-54.6405}];
  assert.strictEqual(R.analisarOrdem(start,perto,{}).revisitasRua,1);});

t('zip com descritor de dados: entradas pelo diretório central',()=>{
  // Mesmo formato do Excel de rota real: cabeçalho local com tamanho zerado
  // e tamanho/posição só no diretório central. Ler o local quebrava tudo.
  const nome=Buffer.from('xl/worksheets/sheet1.xml');
  const dados=Buffer.from('CONTEUDO-DA-ABA');
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);
  local.writeUInt16LE(8,8);local.writeUInt32LE(0,18); // tamComp local zerado
  local.writeUInt16LE(nome.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);
  central.writeUInt16LE(8,10);central.writeUInt32LE(dados.length,20);
  central.writeUInt16LE(nome.length,28);central.writeUInt32LE(0,42);
  const buf=new Uint8Array(Buffer.concat([local,nome,dados,central,nome]));
  const e=R.entradasZip(buf);
  assert.strictEqual(e.length,1);assert.strictEqual(e[0].nome,'xl/worksheets/sheet1.xml');
  assert.strictEqual(e[0].tamComp,dados.length);
  assert.strictEqual(Buffer.from(buf.slice(e[0].inicio,e[0].inicio+e[0].tamComp)).toString(),'CONTEUDO-DA-ABA');});

t('organizacao em sacos POR PARADA: 10 em 10 paradas, ordem preservada',()=>{
  const paradas=Array.from({length:80},(_,i)=>({id:String(i),packages:i<27?2:1,status:'pendente'}));
  const sacos=R.organizarSacos(paradas,10);
  assert.strictEqual(sacos.reduce((a,x)=>a+x.pacotes,0),107);
  assert.strictEqual(sacos.length,8,'80 paradas de 10 em 10 = 8 sacos');
  assert.ok(sacos.every(x=>x.itens.length<=10),'nenhum saco passa de 10 paradas');
  assert.deepStrictEqual(sacos.flatMap(x=>x.itens.map(i=>i.posicao)),
    Array.from({length:80},(_,i)=>i+1));
  assert.strictEqual(sacos[0].posicaoInicial,1);
  assert.strictEqual(sacos[sacos.length-1].posicaoFinal,80);
  const juntos=R.organizarSacos([{packages:4},{packages:4},{packages:4},{packages:1}],2);
  assert.deepStrictEqual(juntos.map(x=>x.itens.length),[2,2],'separa por parada, nao por pacote');
  assert.deepStrictEqual(juntos.map(x=>x.pacotes),[8,5],'pacotes de cada parada vao juntos');
  const grande=R.organizarSacos([{packages:12},{packages:1}],10);
  assert.strictEqual(grande.length,1,'parada com muitos pacotes nao divide o saco');
  assert.strictEqual(sacos[0].pacoteInicial,1);
  assert.strictEqual(sacos[0].posicaoFinal,10,'Saco 1: Paradas 1 a 10');
  assert.strictEqual(sacos[1].posicaoInicial,11);
  assert.strictEqual(sacos[sacos.length-1].pacoteFinal,107);
  const variados=R.organizarSacos([
   {packages:1,ordemPacote:48},{packages:1,ordemPacote:3},
   {packages:2,pedidos:[{sequence:91},{sequence:7}]},
   {packages:1,ordemPacote:12}],10);
  assert.strictEqual(variados.length,1);
  assert.deepStrictEqual(variados[0].ordensPacote,[48,3,91,7,12]);
  assert.strictEqual(variados[0].ordensVariadas,true,'ordem variada avisa');
  const sequencia=R.organizarSacos(
   Array.from({length:10},(_,i)=>({packages:1,ordemPacote:i+1})),10);
  assert.strictEqual(sequencia[0].ordensVariadas,false,'1 a 10 em sequencia nao alerta');
  assert.strictEqual(sequencia[0].pacoteFinal,10);
  assert.strictEqual(R.organizarSacos([],10).length,0);
  assert.strictEqual(R.organizarSacos([{packages:1}],0)[0].pacotes,1,'limite invalido vira padrao');
});

t('agrupar: mesmo Stop com casas diferentes não junta; status diferente não junta',()=>{
  const l=R.agruparParadas([
    {address:'Rua A, 10',enderecoBase:'Rua A, 10',paradaOriginal:'5',packages:1,status:'pendente',lat:-20.44,lng:-54.64},
    {address:'Rua A, 20',enderecoBase:'Rua A, 20',paradaOriginal:'5',packages:1,status:'pendente',lat:-20.441,lng:-54.641},
    {address:'Rua A, 10',enderecoBase:'Rua A, 10',paradaOriginal:'5',packages:2,status:'entregue',lat:-20.44,lng:-54.64}]);
  assert.strictEqual(l.length,3);});
t('partida sem ponto não vira coordenada 0,0 (km absurdo do print)',()=>{
  assert.strictEqual(R.pontoValido({lat:null,lng:null}),false);
  assert.strictEqual(R.pontoValido({lat:0,lng:0}),false);
  assert.strictEqual(R.haversineKm({lat:null,lng:null},{lat:-20.44,lng:-54.64}),null);
  const s=[{address:'Rua A, 10',lat:-20.44,lng:-54.64,status:'pendente',packages:2},
           {address:'Rua B, 20',lat:-20.45,lng:-54.65,status:'pendente',packages:1},
           {address:'Sem ponto',lat:null,lng:null,status:'pendente',packages:1}];
  const r=R.summarize({label:'',lat:null,lng:null},s,{roadFactor:1.3,speedKmh:28,stopMinutes:2});
  assert.ok(r.remainingKm>0&&r.remainingKm<5,'remainingKm='+r.remainingKm);
  assert.strictEqual(r.semPartida,true);assert.strictEqual(r.packagesPending,4);
  assert.ok(r.eta-Date.now()<2*3600000,'eta longe demais');});
t('quantidade de pacotes de cada pedido preservada p/ card de cada pacote',()=>{
  const rows=[['Sequence','Stop','SPX TN','Destination Address','Bairro','City','Zipcode/Postal code','Latitude','Longitude','Pacotes'],
    ['7','3','COD1','Rua A, 10','Centro','Cidade','79000-000','-20.44','-54.64','3'],
    ['8','3','COD2','Rua A, 10','Centro','Cidade','79000-000','-20.44','-54.64','1']];
  const r=R.parseImportRows(rows);
  assert.strictEqual(r.paradas.length,1);assert.strictEqual(r.paradas[0].packages,4);
  assert.deepStrictEqual(r.paradas[0].pedidos.map(x=>[x.code,x.sequence,x.packages]),
    [['COD1',7,3],['COD2',8,1]]);
});
t('localizacao correta: trocado corrige, fora do Brasil vira sem ponto',()=>{
  assert.deepStrictEqual(R.corrigirPonto(-20.44,-54.64),{lat:-20.44,lng:-54.64});
  assert.deepStrictEqual(R.corrigirPonto(-54.64,-20.44),{lat:-20.44,lng:-54.64});
  assert.strictEqual(R.corrigirPonto(40.71,-74.00),null);
  assert.strictEqual(R.corrigirPonto(null,-54.64),null);
  assert.deepStrictEqual(R.parseCoords('-54.6464, -20.4428'),{lat:-20.4428,lng:-54.6464});
  const rows=[['Sequence','Destination Address','City','Latitude','Longitude'],
    ['1','Rua A, 10','Cidade','-54.64','-20.44'],
    ['2','Rua B, 20','Cidade','40.71','-74.00']];
  const r=R.parseImportRows(rows);
  assert.strictEqual(r.paradas[0].lat,-20.44);assert.strictEqual(r.paradas[0].lng,-54.64);
  assert.strictEqual(r.paradas[1].lat,null);assert.strictEqual(r.paradas[1].lng,null);
});
t('mesmo endereco com pontos longe nao junta (lugar errado)',()=>{
  const l=R.agruparParadas([
    {address:'Rua A, 10',enderecoBase:'Rua A, 10',packages:1,status:'pendente',lat:-20.44,lng:-54.64},
    {address:'Rua A, 10',enderecoBase:'Rua A, 10',packages:1,status:'pendente',lat:-20.50,lng:-54.70},
    {address:'Rua A, 10',enderecoBase:'Rua A, 10',packages:1,status:'pendente',lat:-20.4401,lng:-54.6401}]);
  assert.strictEqual(l.length,2);assert.strictEqual(l[0].packages,2);});

t('rota aberta: inicio e fim distintos, sem voltar ao comeco',()=>{
  const inicio={lat:-20.44,lng:-54.64};
  const paradas=Array.from({length:12},(_,i)=>({id:String(i),address:'Rua '+(i+1)+', '+(i+1),
    lat:-20.44,lng:-54.64-(i+1)*0.01,priority:1,status:'pendente',packages:1}));
  const embaralhadas=[...paradas].reverse();
  const o=R.optimize(inicio,embaralhadas,{roadFactor:1});
  const analise=R.analisarOrdem(inicio,o,{roadFactor:1});
  const comVolta=R.analisarOrdem(inicio,o,{roadFactor:1,returnToStart:true});
  assert.strictEqual(o[o.length-1].id,'11','termina na parada mais longe, nao volta');
  assert.ok(analise.km<13,'km da rota aberta '+analise.km);
  assert.ok(comVolta.km>analise.km+10,'voltar custaria o dobro');
  const r=R.summarize(inicio,o,{roadFactor:1,speedKmh:30,stopMinutes:2});
  assert.ok(Math.abs(r.totalKm-analise.km)<0.01,'resumo sem trecho de volta');
});

t('janela de horario entra na otimizacao e parada nova entra no menor desvio',()=>{
  assert.deepStrictEqual(R.janelaMinutos('08:00-12:00'),{inicio:480,fim:720});
  assert.deepStrictEqual(R.janelaMinutos('ate 12h'),{inicio:null,fim:720});
  assert.strictEqual(R.janelaMinutos(''),null);
  const inicio={lat:-20.44,lng:-54.64};
  const perto={id:'perto',address:'Rua A, 1',lat:-20.44,lng:-54.625,priority:1,status:'pendente',packages:1,window:'08:00-18:00'};
  const longeUrgente={id:'longe',address:'Rua B, 1',lat:-20.44,lng:-54.67,priority:1,status:'pendente',packages:1,window:'ate 08:05'};
  const oito=new Date();oito.setHours(8,0,0,0);
  const o=R.optimize(inicio,[perto,longeUrgente],{roadFactor:1,inicioEm:oito.getTime(),velocidadeKmh:60,paradaMin:2});
  assert.strictEqual(o[0].id,'longe','quem vence cedo vai primeiro');
  const pendentes=[{id:'1',lat:-20.44,lng:-54.65,priority:1,status:'pendente'},
                   {id:'2',lat:-20.44,lng:-54.67,priority:1,status:'pendente'}];
  const nova={id:'nova',lat:-20.44,lng:-54.66,priority:1,status:'pendente'};
  assert.deepStrictEqual(R.inserirMelhorPosicao(inicio,pendentes,nova,{}).map(p=>p.id),
    ['1','nova','2'],'entra no meio, nao no fim');
});

t('prints 20:45: mesma casa com complemento diferente e uma parada so',()=>{
  const l=R.agruparParadas([
    {address:'Rua Exemplo, 128, portão azul',enderecoBase:'Rua Exemplo, 128, portão azul',bairro:'Centro',cidade:'Cidade',cep:'79000-000',packages:2,status:'pendente',lat:-20.44,lng:-54.64,code:'A',ordemPacote:5},
    {address:'Rua Exemplo, 128, árvore na frente',enderecoBase:'Rua Exemplo, 128, árvore na frente',bairro:'Centro',cidade:'Cidade',cep:'79000-000',packages:2,status:'pendente',lat:-20.44,lng:-54.64,code:'B',ordemPacote:3},
    {address:'Rua Exemplo, 130, portão azul',enderecoBase:'Rua Exemplo, 130, portão azul',bairro:'Centro',cidade:'Cidade',cep:'79000-000',packages:1,status:'pendente',lat:-20.4401,lng:-54.6401,code:'C',ordemPacote:9}]);
  assert.strictEqual(l.length,2,'128 junta, 130 e outra casa');
  assert.strictEqual(l[0].packages,4);
  assert.strictEqual(l[0].enderecoBase,'Rua Exemplo, 128','cabecalho sem complemento de um so');
  assert.deepStrictEqual(l[0].complementos,['portão azul','árvore na frente'],'complemento de cada pacote guardado');
  assert.deepStrictEqual(l[0].pedidos.map(x=>x.address),
    ['Rua Exemplo, 128, portão azul','Rua Exemplo, 128, árvore na frente']);
  assert.strictEqual(R.complementoEndereco('Rua Exemplo, 128, Centro','Centro','Cidade'),'','bairro nao vira complemento');
});

t('seguir em frente: diagonal de quadra custa mais que seguir na rua',()=>{
  const a={lat:-20.44,lng:-54.64};
  const leste={lat:-20.44,lng:-54.64+0.01}; // ~1,04 km em linha reta
  const diagonal={lat:-20.44+0.00636,lng:-54.64+0.0068}; // mesma linha reta, atravessando quadras
  assert.ok(Math.abs(R.haversineKm(a,leste)-R.haversineKm(a,diagonal))<0.05,'mesma linha reta');
  assert.ok(R.distanciaRuaKm(a,diagonal,1.3)>R.distanciaRuaKm(a,leste,1.3)*1.15,
    'diagonal por quadras mais cara: '+R.distanciaRuaKm(a,diagonal,1.3)+' x '+R.distanciaRuaKm(a,leste,1.3));
});

t('prints 30/12: grade de quadras com 77 paradas sem pular e voltar depois',()=>{
  // Cenario sintetico no padrao dos prints: paradas nas ruas de uma
  // grade, partida num canto. Mede o deslocamento real em L (quadras),
  // nao o km do proprio otimizador. Antes (linha reta): 7,87 km de
  // quadras, 3 retornos de sentido. Nenhum dado real.
  let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
  const lat0=-20.44,lng0=-54.64,kx=111.32*Math.cos(lat0*Math.PI/180),ky=110.57;
  const paradas=[];
  for(let i=0;i<77;i++){
    let x,y,rua,num;
    if(rnd()<0.55){const linha=Math.floor(rnd()*8);y=linha*0.12;x=rnd()*0.9;rua='Rua Horizontal '+(linha+1);num=Math.round(x*1000);}
    else{const linha=Math.floor(rnd()*10);x=linha*0.1;y=rnd()*0.84;rua='Rua Vertical '+(linha+1);num=Math.round(y*1000);}
    paradas.push({id:String(i),enderecoBase:rua+', '+num,lat:lat0+y/ky,lng:lng0+x/kx,x,y,
      priority:1,status:'pendente',packages:1});}
  const inicio={lat:lat0+0.78/ky,lng:lng0+0.95/kx,x:0.95,y:0.78};
  const kmQuadras=ordem=>{let km=0;const pts=[inicio,...ordem];
    for(let i=1;i<pts.length;i++)km+=Math.abs(pts[i].x-pts[i-1].x)+Math.abs(pts[i].y-pts[i-1].y);return km;};
  const o=R.optimize(inicio,paradas,{}); // orcamento padrao da busca forte
  assert.strictEqual(new Set(o.map(p=>p.id)).size,77,'nenhuma parada perdida');
  assert.ok(kmQuadras(o)<7.6,'km de quadras '+kmQuadras(o).toFixed(2)+' (antes 7,87)');
  const leitura=R.analisarOrdem(inicio,o,{});
  assert.ok(leitura.retornos<=3,'retornos de sentido '+leitura.retornos);
  // Otimizar de novo nunca piora o km de quadras de forma material.
  const o2=R.optimize(inicio,o,{});
  assert.ok(kmQuadras(o2)<=kmQuadras(o)+0.02,
    'segunda otimizacao nao piora: '+kmQuadras(o).toFixed(2)+' -> '+kmQuadras(o2).toFixed(2));
});

t('parada no caminho entra na passagem, reotimizar do meio nao volta atras',()=>{
  const inicio={lat:-20.44,lng:-54.65};
  const noCaminho={id:'caminho',enderecoBase:'Rua Alfa, 500',lat:-20.44,lng:-54.645,priority:1,status:'pendente',packages:1};
  const adiante={id:'adiante',enderecoBase:'Rua Alfa, 900',lat:-20.44,lng:-54.641,priority:1,status:'pendente',packages:1};
  const norte={id:'norte',enderecoBase:'Rua Beta, 100',lat:-20.436,lng:-54.641,priority:1,status:'pendente',packages:1};
  const o=R.optimize(inicio,[norte,adiante,noCaminho],{});
  assert.deepStrictEqual(o.map(p=>p.id),['caminho','adiante','norte'],
    'entrega no caminho seguindo em frente, sem pular e contornar');
  // No meio do dia, de onde ele esta: pendentes adiante, nada atras.
  const meio={lat:-20.44,lng:-54.643};
  const o2=R.optimize(meio,[norte,adiante],{});
  assert.strictEqual(o2[0].id,'adiante','reotimiza partindo de onde esta');
});

t('reotimizar rota salva por otimizador antigo: versao invalida e troca aceita',()=>{
  // Prints 30/12 10:39: ordem identica apos atualizar. Causa: estado
  // salvo "ja otimizada" sem versao do otimizador bloqueava o botao.
  assert.ok(Number.isInteger(R.VERSAO_OTIMIZADOR)&&R.VERSAO_OTIMIZADOR>=2,'versao gravavel');
  const fs=require('fs'),path=require('path');
  const app=fs.readFileSync(path.join(__dirname,'..','js','app.js'),'utf8');
  for(const trecho of ['otimizadorVersao:null',
    'm.otimizadorVersao!==RotaCore.VERSAO_OTIMIZADOR',
    'm.otimizacaoEsgotadaAssinatura=null',
    "'otimizador-v'+",
    'estado.otimizadorVersao=RotaCore.VERSAO_OTIMIZADOR',
    'RotaCore.decidirAceitarOtimizacao(antes,depois)',
    'if(decisao.aceitar)estado.paradas=feitas.concat(ordenadas)'])
   assert.ok(app.includes(trecho),trecho);
  // Cruzamento desenhado (gravata) conta 1; ordem em volta conta 0.
  const lat0=-20.44,lng0=-54.64,kx=111.32*Math.cos(lat0*Math.PI/180),ky=110.57;
  const pt=(id,x,y,rua)=>({id,enderecoBase:rua+', 100',lat:lat0+y/ky,lng:lng0+x/kx,
    priority:1,status:'pendente',packages:1});
  const a=pt('a',0,0,'Rua Alfa'),b=pt('b',0.2,0.2,'Rua Beta'),
        c=pt('c',0.2,0,'Rua Gama'),d=pt('d',0,0.2,'Rua Delta');
  const inicio={lat:lat0,lng:lng0-0.05/kx};
  assert.strictEqual(R.analisarOrdem(inicio,[a,b,c,d],{}).cruzamentos,1,'gravata cruza');
  assert.strictEqual(R.analisarOrdem(inicio,[a,c,b,d],{}).cruzamentos,0,'volta sem cruzar');
  // Decisao: km igual com menos voltas aceita; piora material nao;
  // sem ganho nenhum nao troca (botao bloqueia depois).
  const base={km:5,revisitasRua:2,retornos:2,cruzamentos:1};
  assert.strictEqual(R.decidirAceitarOtimizacao(base,{km:5.03,revisitasRua:0,retornos:0,cruzamentos:0}).aceitar,true,'menos voltas sem piora material');
  assert.strictEqual(R.decidirAceitarOtimizacao(base,{km:5.2,revisitasRua:0,retornos:0,cruzamentos:0}).aceitar,true,'200 m por 5 voltas/retornos/cruzamentos a menos vale');
  assert.strictEqual(R.decidirAceitarOtimizacao(base,{km:5.5,revisitasRua:0,retornos:0,cruzamentos:0}).aceitar,false,'piora material de km nao aceita');
  assert.strictEqual(R.decidirAceitarOtimizacao(base,{...base}).melhorou,false,'sem ganho nao troca');
  assert.strictEqual(R.decidirAceitarOtimizacao(base,{km:4.9,revisitasRua:2,retornos:2,cruzamentos:1}).aceitar,true,'ganho de km aceita');
  // Rota salva na ordem ruim antiga -> reotimizar muda para melhor,
  // status preservado; segunda vez sem ganho material.
  const feita=pt('feita',-0.05,0,'Rua Alfa');feita.status='entregue';
  const paradas=[feita,b,c,d,a].map(p=>({...p}));
  const pendentes=paradas.filter(p=>p.status==='pendente');
  const antes=R.analisarOrdem(inicio,pendentes,{});
  const ordenadas=R.optimize(inicio,pendentes,{});
  const depois=R.analisarOrdem(inicio,ordenadas,{});
  assert.strictEqual(R.decidirAceitarOtimizacao(antes,depois).aceitar,true,'troca para a melhor');
  assert.strictEqual(paradas[0].status,'entregue','entrega preservada');
  const o2=R.optimize(inicio,ordenadas,{});
  const depois2=R.analisarOrdem(inicio,o2,{});
  assert.ok(depois2.km<=depois.km+0.05,'segunda sem piora material');
});

t('busca forte 30/12 11:10: cruzamento no custo, resposta honesta e notificacao em grade',()=>{
  assert.ok(R.VERSAO_OTIMIZADOR>=4,'otimizador 4');
  const fs=require('fs'),path=require('path');
  const core=fs.readFileSync(path.join(__dirname,'..','js','rota-core.js'),'utf8');
  const app=fs.readFileSync(path.join(__dirname,'..','js','app.js'),'utf8');
  const css=fs.readFileSync(path.join(__dirname,'..','css','app.css'),'utf8');
  for(const trecho of ['pesoCruzamento','buscaDelta','deltaObjetivo',
    'ganhoComposto','limiteBusca'])
   assert.ok(core.includes(trecho),trecho);
  for(const trecho of ['toast-detalhes','Conferi e não achei ordem melhor',
    'ainda restam','Conferido em','Otimizando… conferindo'])
   assert.ok(app.includes(trecho),trecho);
  assert.ok(css.includes('.toast-grade')&&css.includes('border-radius:18px'),
    'notificacao cartao contido, nao oval');
  assert.ok(!/\.toast\{[^}]*border-radius:99px/.test(css),'sem oval gigante');
});

console.log(`\n${total} testes no total, ${pass} passando, ${total-pass} falhando`);
process.exit(pass===total?0:1);
