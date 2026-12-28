'use strict';
const assert=require('node:assert/strict');
const C=require('../assets/maestrai-intelligence-core.js');
const row=(name,patch={})=>({projeto:name,gp:'GP1',fase:'Em andamento',ativo:true,na_fila:true,termino:'2026-12-20',horas_planejadas:100,horas_apontadas:80,pct_consumo:80,saldo_horas:20,fat_pendente:1000,fat_pendente_nulo:false,codigos:'',n_alertas:0,prioridade:0,score:0,n_qual:0,...patch});
const rows=[row('A',{codigos:'ESTOURO,VENCIDO,FAT_TRAVADO',n_alertas:3,prioridade:9,score:8,pct_consumo:120,saldo_horas:-150,horas_apontadas:120}),row('B',{codigos:'FAT_TRAVADO',n_alertas:1,prioridade:4,fat_pendente:500}),row('C',{fat_pendente:null,fat_pendente_nulo:true,n_qual:1})];
const raw=rows.map(r=>({...r,apontadas_fat:60,apontadas_nfat:20,valor_projeto:2000,data_golive:'2027-01-10',status_golive:'Pendente'}));
const o=C.overview(rows,raw,null);
assert.equal(o.critical.length,1,'Original critical definition must remain intact');
assert.equal(o.exposure,1500,'Risk exposure deduplicated, excludes missing values');
assert.equal(o.unknownPending,1);
assert.equal(o.pending,1500);
assert.equal(o.nonbillable,25);
assert.equal(o.rank[0].projeto,'A');
assert.equal(o.coverage,4);
assert.equal(C.overview([],[],null).index,null);
const photos=[
 {data_base:'2026-11-27',projeto:'A',gp:'GP1',fase:'Em andamento',pct_consumo:130,saldo_horas_fat:-150,fat_pendente:1500,horas_apontadas:100},
 {data_base:'2026-11-27',projeto:'B',gp:'GP1',fase:'Em andamento',pct_consumo:70,saldo_horas_fat:30,fat_pendente:500,horas_apontadas:65},
 {data_base:'2026-12-10',projeto:'A',gp:'GP1',fase:'Em andamento',pct_consumo:130,saldo_horas_fat:-150,fat_pendente:1500,horas_apontadas:110}
];
const newRows=[row('A',{pct_consumo:90,saldo_horas:1,fat_pendente:1000}),row('B',{fase:'Encerrado',ativo:false,pct_consumo:80,saldo_horas:20,fat_pendente:0})];
let h=C.history(photos,newRows,'2026-12-27',{},30);
assert.equal(h.ref,'2026-11-27');assert.equal(h.recovered,1);assert.equal(h.closed,1);assert.equal(h.reduced,1000);assert.equal(h.recovery,100);
assert.equal(C.history([],newRows,'2026-12-27',{},30).recovered,null);
const ca=C.capacity([{gp:'GP1',profissional:'X',mes:'2026-12-01',horas:80,origem:'projeto'},{gp:'GP2',profissional:'X',mes:'2026-12-01',horas:50},{gp:'GP1',profissional:'Y',mes:'2026-12-01',horas:20}], '2026-12',{gp:'GP1'},{'2026-12|X':100},'lideranca');
assert.equal(ca.people,2);assert.equal(ca.covered,1);assert.equal(ca.shortage,30);assert.equal(ca.own,100);assert.equal(ca.completeScope,false);assert.equal(ca.persons[0].other,50);
const as=C.actionStats([{status:'concluida',created_at:'2026-12-01',completed_at:'2026-12-03',due_date:'2026-12-05'},{status:'aberta',due_date:'2026-12-10'}],'2026-12-27');
assert.equal(as.onTime,100);assert.equal(as.overdue,1);assert.equal(as.meanDays,2);
const fi=C.finance(rows,'2026-12-27',raw,50,[{projeto:'A',eac:140}]);assert.equal(fi.projects[0].cost,1000);assert.equal(fi.projects[0].estimate,-5000);
const sim=C.scenario({days:5,count:2,week:20,weeks:3,reduction:10,rate:50},rows[1],o,raw);assert.equal(sim.extra,120);assert.equal(sim.newDate,'2027-01-05');assert.equal(sim.avoid,2);assert.equal(sim.cost,100);
assert.equal(C.scenario({},null,o,raw).date,null);
assert.equal(C.num(null),null);
console.log('PASS: critical definition, exposure, data coverage, history, absent history, scoped capacity, actions, financial model, scenario.');
