const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const front=path.join(__dirname,'finvista-frontend');
const ts=require(path.join(front,'node_modules/typescript'));
const cache=new Map();let changeVersion=false;
const fixture=[
 {id:1,tipo:'RECEITA',categoria:'Serviços',centro:'Receitas de Serviços',valor:400,receitaIndicador:true},
 {id:1,tipo:'RECEITA',categoria:'Aplicações',centro:'Aplicação',valor:600,receitaIndicador:false},
 {id:2,tipo:'RECEITA',categoria:'Serviços',centro:'Receitas de Serviços',valor:200,receitaIndicador:false},
 {id:3,tipo:'RECEITA',categoria:'Projeto',centro:'Projeto A',valor:300,receitaIndicador:true},
 {id:4,tipo:'RECEITA',categoria:'Serviços',centro:'Sem centro',valor:100,receitaIndicador:false},
 {id:5,tipo:'RECEITA',categoria:'Serviços',centro:'Empréstimo',valor:50,receitaIndicador:false},
 {id:6,tipo:'DESPESA',categoria:'Materiais',centro:'Administrativo',valor:150,receitaIndicador:true},
];
async function fakeFetch(url){
 const q=new URL(url).searchParams,start=q.get('inicio'),end=q.get('fim'),prior=!start.startsWith('2026-10');
 const filtro={criterio:q.get('criterio'),periodo:q.get('periodo'),situacao:q.get('situacao'),categoria:q.get('categoria')||'',centro:q.get('centro')||''};
 for(const key of ['situacoes','categorias','centros'])if(q.has(key+'Json'))filtro[key]=JSON.parse(q.get(key+'Json'));
 const factor=prior?.5:1;
 return {ok:true,json:async()=>({clienteId:null,filtro,intervalo:{inicio:start,fim:end},hoje:'2026-11-26',
  regrasReceita:[{clienteId:7,empresa:'LR Clinic',configurada:true,centros:['Receitas de Serviços'],versao:changeVersion&&prior?1:0},
    {clienteId:8,empresa:'Outra empresa',configurada:true,centros:['Projeto A'],versao:0}],
  linhas:fixture.map(x=>({...x,valor:x.valor*factor,data:start,descricao:'Teste '+x.id,documento:null,competencia:start,vencimento:start,
    principalOriginal:1000*factor,principalRealizado:400*factor,principalAberto:600*factor,liquidoRealizado:400*factor,liquidoAberto:600*factor})),
  categorias:['Serviços','Projeto','Materiais','Aplicações'],centros:['Receitas de Serviços','Projeto A','Administrativo'],exclusoes:{},metas:[],orcamentos:[]})};
}
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
 const module={exports:{}};cache.set(file,module);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,URLSearchParams,AbortController,fetch:fakeFetch,Date,Math,console,Map,Set,JSON,Number,String,Array,Object,Blob,setTimeout,
  require:name=>name.includes('config/api')?{API_URL:'https://example.test'}:name.includes('costCenterService')?{getCostClassifications:async()=>[]}:load(path.resolve(path.dirname(file),name+'.ts'))},{filename:file});return module.exports;
}
(async()=>{
 const a=load(path.join(front,'src/services/financialPageAdapters.ts'));
 const policy=load(path.join(front,'src/services/revenueIndicatorPolicy.ts'));
 const f={consolidado:true,criterio:'COMPETENCIA',periodo:'PERSONALIZADO',referencia:'2026-10-01',inicio:'2026-10-01',fim:'2026-10-31',situacao:'TODAS',categoria:'',centro:''};
 const d=await a.dashboardForFilter(f);
 assert.equal(d.indicadores.receita,700);assert.equal(d.indicadores.despesa,150);assert.equal(d.indicadores.resultado,550);
 assert.equal(d.indicadores.receitaMesAnterior,350);assert.equal(d.indicadores.despesaMesAnterior,75);
 assert.ok(Math.abs(d.indicadores.margem-550/700*100)<1e-10);
 assert.equal(d.registros.receitasAtual,2);assert.equal(d.itens.find(i=>i.id===1).valorSelecionado,400);
 assert.equal(d.itens.find(i=>i.id===1).valorContabilizadoIntegral,1000);
 assert.deepEqual(Array.from(d.itens.find(i=>i.id===1).centros),['Receitas de Serviços']);
 assert.equal(d.itens.some(i=>i.id===2),false); // Mesmo centro em outra empresa nao configurado.
 assert.equal(d.meses[0].receita,700);assert.equal(d.meses[0].despesa,150);
 const c=await a.dashboardForFilter({...f,categorias:['Serviços']});assert.equal(c.indicadores.receita,400);
 const baixa=await a.dashboardForFilter({...f,criterio:'BAIXA'});assert.equal(baixa.meses[0].recebimentos.recebido,700);
 const raw=a.monthlyLines(fixture.map(l=>({...l,data:'2026-10-01'})),'2026-10-01','2026-10-31');
 assert.equal(raw[0].receita,1650);assert.equal(raw[0].despesa,150);
 assert.throws(()=>policy.revenueIndicatorLines([{tipo:'RECEITA',centro:'Receitas de Serviços',valor:100}]),/Atualize o servidor/);
 changeVersion=true;await assert.rejects(()=>a.dashboardForFilter(f),/configuração de receitas mudou/);
 console.log('PASS: receita por empresa, mesmo centro com regras distintas, rateio 400/1000, margem, meses, periodo anterior, categorias, Baixa, detalhe/CSV, fluxo bruto e conflito de versao.');
})().catch(e=>{console.error(e);process.exitCode=1;});
