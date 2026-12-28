/* MaestrAI — pure decision analytics. No database mutation. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MI_core=api;})(typeof window!=='undefined'?window:this,function(){
'use strict';
const ACTIVE=new Set(['Em planejamento','Em andamento','Homologação','Em encerramento','Paralisado']);
const GRAVE=new Set(['ESTOURO','ENC_TRAVADO','FAT_PEND','SAUDE_CRIT','SALDO_NEG']);
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const val=v=>num(v)??0, sum=(a,k)=>a.reduce((s,x)=>s+val(typeof k==='function'?k(x):x[k]),0);
const day=v=>{if(!v)return null;const t=Date.parse(String(v).slice(0,10)+'T00:00:00Z');return Number.isFinite(t)?Math.floor(t/86400000):null;};
const iso=d=>Number.isFinite(d)?new Date(d*86400000).toISOString().slice(0,10):null;
const ratio=(a,b)=>b>0?a/b:null, pct=(a,b)=>b>0?a/b*100:null;
const bounded=n=>Math.max(0,Math.min(100,n));
const has=(r,k)=>String(r.codigos||'').split(',').includes(k);
const grave=r=>String(r.codigos||'').split(',').some(k=>GRAVE.has(k));
const active=r=>r.ativo===true||ACTIVE.has(r.fase);
const key=r=>String(r.projeto||'');
const riskProxy=r=>num(r.pct_consumo)!==null&&num(r.pct_consumo)>100||num(r.saldo_horas_fat)!==null&&num(r.saldo_horas_fat)<-100;
const proxyKnown=r=>num(r.pct_consumo)!==null&&num(r.saldo_horas_fat)!==null;
const pendingKnown=r=>!r.fat_pendente_nulo&&num(r.fat_pendente)!==null&&num(r.fat_pendente)>=0;
function unique(rows){const m=new Map();rows.forEach(r=>{if(key(r))m.set(key(r),r)});return [...m.values()];}
function overview(rows,raw,capacity){
 const all=unique(rows),at=all.filter(active),rmap=new Map(raw.map(r=>[key(r),r]));
 const critical=at.filter(grave), exposed=all.filter(r=>(active(r)&&(grave(r)||has(r,'FAT_TRAVADO'))||has(r,'FAT_PEND'))&&pendingKnown(r)&&r.fat_pendente>0);
 const eligible=all.filter(r=>(active(r)||r.fase==='Encerrado')&&pendingKnown(r));
 const pending=sum(eligible,'fat_pendente'), exposure=sum(exposed,'fat_pendente');
 const dated=at.filter(r=>day(r.termino)!==null&&r.fase!=='Em encerramento'), overdue=dated.filter(r=>has(r,'VENCIDO'));
 const planned=at.filter(r=>num(rmap.get(key(r))?.pct_consumo)!==null&&val(r.horas_planejadas)>0);
 const over=planned.filter(r=>r.pct_consumo>100);
 const knownFat=at.map(r=>rmap.get(key(r))).filter(r=>r&&num(r.apontadas_fat)!==null&&num(r.apontadas_nfat)!==null&&val(r.apontadas_fat)>=0&&val(r.apontadas_nfat)>=0);
 const fat=sum(knownFat,'apontadas_fat'),nf=sum(knownFat,'apontadas_nfat');
 const completeness=at.filter(r=>r.n_qual===0).length;
 const pendingEligible=all.filter(r=>active(r)||r.fase==='Encerrado');
 const dimensions=[
  {name:'Financeiro',value:ratio(exposure,pending)===null?null:bounded(100-pct(exposure,pending)),detail:eligible.length+'/'+pendingEligible.length+' com pendente informado'},
  {name:'Prazo',value:dated.length?bounded(100-pct(overdue.length,dated.length)):null,detail:dated.length+' projetos com término'},
  {name:'Horas',value:planned.length?bounded(100-pct(over.length,planned.length)):null,detail:planned.length+' com planejamento e consumo'},
  {name:'Capacidade',value:capacity&&capacity.covered>0&&capacity.completeScope?bounded(100-pct(capacity.overloaded,capacity.covered)):null,detail:capacity&&capacity.covered?capacity.covered+'/'+capacity.people+' com capacidade local informada':'sem capacidade informada'},
  {name:'Dados',value:at.length?pct(completeness,at.length):null,detail:at.length+' projetos ativos'}
 ];
 const ds=dimensions.filter(x=>x.value!==null);
 const rank=all.filter(r=>r.na_fila&&r.n_alertas>0).sort((a,b)=>b.prioridade-a.prioridade||b.score-a.score);
 return {active:at,critical,rank,exposed,pending,exposure,eligible:eligible.length,unknownPending:pendingEligible.length-eligible.length,dated,overdue,planned,over,completeness,fat,nf,knownFat:knownFat.length,nonbillable:pct(nf,fat+nf),dimensions,index:ds.length>=3?sum(ds,'value')/ds.length:null,coverage:ds.length,criticalRate:pct(critical.length,at.length)};
}
function history(fotos,rows,base,params,days){
 const b=day(base), start=b===null?null:b-days, allowed=Array.isArray(fotos)?fotos:[], filt=r=>(!params.gp||r.gp===params.gp)&&(!params.fase||r.fase===params.fase)&&(!params.faixa||rawBand(val(r.pct_consumo))===params.faixa);
 const groups=new Map();
 allowed.forEach(r=>{const d=day(r.data_base);if(d===null||b===null||d>b||!filt(r))return;const a=groups.get(d)||[];a.push(r);groups.set(d,a)});
 const live=rows.map(r=>({projeto:r.projeto,gp:r.gp,fase:r.fase,horas_apontadas:r.horas_apontadas,saldo_horas_fat:r.saldo_horas,pct_consumo:r.pct_consumo,fat_pendente:r.fat_pendente_nulo?null:r.fat_pendente}));
 if(b!==null)groups.set(b,live);
 const dates=[...groups.keys()].sort((a,b)=>a-b), ref=dates.filter(d=>d<=start&&d<b).pop()??null;
 const from=ref??dates.find(d=>d>=start)??null;
 const points=dates.filter(d=>from!==null&&d>=from).map(d=>{const a=unique(groups.get(d)),at=a.filter(active),known=at.filter(proxyKnown),pend=a.filter(r=>(active(r)||r.fase==='Encerrado')&&num(r.fat_pendente)!==null);return {date:iso(d),active:at.length,risk:known.filter(riskProxy).length,known:known.length,negativeHours:sum(at,r=>Math.max(0,-val(r.saldo_horas_fat))),pending:sum(pend,'fat_pendente'),pendingKnown:pend.length};});
 const closedByMonth=new Map(),seenClose=new Set();
 for(let i=1;i<dates.length;i++){const d=dates[i];if(d<start)continue;const old=new Map(unique(groups.get(dates[i-1])||[]).map(r=>[key(r),r]));for(const r of unique(groups.get(d)||[])){if(r.fase==='Encerrado'&&old.has(key(r))&&active(old.get(key(r)))&&!seenClose.has(key(r))){seenClose.add(key(r));const m=monthKey(iso(d));closedByMonth.set(m,(closedByMonth.get(m)||0)+1)}}}
 const comparable=ref!==null&&b!==null&&b>ref, prev=unique(groups.get(ref)||[]),now=unique(groups.get(b)||[]),nmap=new Map(now.map(r=>[key(r),r]));
 const paired=prev.filter(r=>active(r)&&proxyKnown(r)&&nmap.has(key(r))&&proxyKnown(nmap.get(key(r))));
 const was=paired.filter(riskProxy), recovered=was.filter(r=>!riskProxy(nmap.get(key(r))));
 const entered=paired.filter(r=>!riskProxy(r)&&active(nmap.get(key(r)))&&riskProxy(nmap.get(key(r))));
 const closed=prev.filter(r=>active(r)&&nmap.get(key(r))?.fase==='Encerrado');
 const knownPend=prev.filter(r=>nmap.has(key(r))&&num(r.fat_pendente)!==null&&num(nmap.get(key(r)).fat_pendente)!==null);
 const reduced=sum(knownPend,r=>Math.max(0,val(r.fat_pendente)-val(nmap.get(key(r)).fat_pendente)));
 return {points,closedByMonth:[...closedByMonth].sort((a,b)=>a[0].localeCompare(b[0])),ref:comparable?iso(ref):null, paired:paired.length,recovered:comparable?recovered.length:null,was:was.length,recovery:comparable?pct(recovered.length,was.length):null,entered:comparable?entered.length:null,closed:comparable?closed.length:null,reduced:comparable&&knownPend.length?reduced:null,knownPend:knownPend.length,missing:comparable?prev.filter(r=>active(r)&&!nmap.has(key(r))).length:null};
}
function rawBand(p){return p>100?'>100%':p>=90?'90–100%':p>=75?'75–90%':p>=50?'50–75%':p>=25?'25–50%':'0–25%';}
function backtest(fotos,keys,base){
 const b=day(base),g=new Map();
 fotos.forEach(r=>{const d=day(r.data_base),v=num(r.horas_apontadas);if(d===null||v===null||d>b||!keys.has(key(r)))return;const m=g.get(key(r))||new Map();m.set(d,v);g.set(key(r),m)});
 const errors=[];g.forEach(m=>{const a=[...m].sort((x,y)=>x[0]-y[0]);if(a.length<3)return;const z=a[a.length-1], mid=a.filter(x=>z[0]-x[0]>=7&&z[0]-x[0]<=30).pop();if(!mid)return;const first=a.filter(x=>mid[0]-x[0]>=14&&mid[0]-x[0]<=35).shift();if(!first)return;const actual=z[1]-mid[1],rate=(mid[1]-first[1])/(mid[0]-first[0]);if(actual<=0||rate<0)return;errors.push(Math.abs(rate*(z[0]-mid[0])-actual)/actual*100);});
 return {n:errors.length,mape:errors.length?sum(errors,x=>x)/errors.length:null};
}
function actionStats(actions,now){
 const complete=actions.filter(a=>a.status==='concluida'),open=actions.filter(a=>a.status!=='concluida'),overdue=open.filter(a=>day(a.due_date)!==null&&day(a.due_date)<day(now));
 const timed=complete.filter(a=>day(a.completed_at)!==null&&day(a.due_date)!==null),on=timed.filter(a=>day(a.completed_at)<=day(a.due_date));
 const cycle=complete.filter(a=>day(a.created_at)!==null&&day(a.completed_at)!==null&&day(a.completed_at)>=day(a.created_at));
 return {complete:complete.length,open:open.length,overdue:overdue.length,onTime:pct(on.length,timed.length),timed:timed.length,meanDays:cycle.length?sum(cycle,a=>day(a.completed_at)-day(a.created_at))/cycle.length:null};
}
function monthKey(v){return /^\d{4}-\d{2}/.test(String(v||''))?String(v).slice(0,7):'';}
function capacity(rows,month,params,provided,role){
 const scoped=rows.filter(r=>monthKey(r.mes)===month&&r.profissional),mine=scoped.filter(r=>r.gp&&(!params.gp||params.gp===r.gp));
 const names=new Set(mine.map(r=>String(r.profissional)));
 const persons=[...names].map(name=>{
   const related=scoped.filter(r=>String(r.profissional)===name),focus=mine.filter(r=>String(r.profissional)===name);
   const known=num(provided[month+'|'+name]),total=sum(related,'horas'),own=sum(focus,'horas');
   return {name,own,total,other:Math.max(0,total-own),cap:known!==null&&known>=0?known:null,free:known!==null&&known>=0?known-total:null,projectLinked:sum(focus.filter(r=>r.origem==='projeto'),'horas')};
 }).sort((a,b)=>b.total-a.total);
 const covered=persons.filter(p=>p.cap!==null), completeScope=role!=='gp'&&covered.length>0&&covered.length===persons.length;
 return {persons,people:persons.length,covered:covered.length,completeScope,overloaded:covered.filter(p=>p.free<0).length,free:sum(covered,p=>Math.max(0,p.free)),shortage:sum(covered,p=>Math.max(0,-p.free)),own:sum(persons,'own'),loaded:sum(persons,'total'),linked:sum(persons,'projectLinked')};
}
function finance(rows,base,raw,rate,forecasts){
 const all=unique(rows),b=day(base),map=new Map(raw.map(r=>[key(r),r])),fm=new Map(forecasts.map(r=>[key(r),r]));
 const groups=new Map();all.filter(r=>active(r)&&r.fase!=='Em encerramento'&&pendingKnown(r)&&r.fat_pendente>0).forEach(r=>{const d=day(r.termino),m=d===null?'Sem data':b!==null&&d<b?'Vencidos':monthKey(r.termino);groups.set(m,(groups.get(m)||0)+r.fat_pendente);});
 const months=[...groups].sort((a,b)=>a[0]==='Vencidos'?-1:b[0]==='Vencidos'?1:a[0]==='Sem data'?1:b[0]==='Sem data'?-1:a[0].localeCompare(b[0]));
 const costRate=num(rate);
 const projects=all.filter(r=>active(r)).map(r=>{const original=map.get(key(r))||{},fc=fm.get(key(r)),nf=num(original.apontadas_nfat),budget=num(original.valor_projeto),eac=num(fc?.eac);return {row:r,nf,cost:nf!==null&&costRate!==null&&costRate>=0?nf*costRate:null,estimate:costRate!==null&&costRate>=0&&budget!==null&&budget>0&&eac!==null?budget-eac*costRate:null,eac};});
 return {months,projects,rate:costRate};
}
function scenario(input,project,overview,raw){
 const n=x=>Math.max(0,val(x)),days=Math.min(365,n(input.days)),count=Math.min(100,n(input.count)),week=Math.min(168,n(input.week)),weeks=Math.min(52,n(input.weeks)),reduction=Math.min(100,n(input.reduction)),rate=num(input.rate);
 const rawMap=new Map(raw.map(x=>[key(x),x]));const p=project&&rawMap.get(key(project));const date=day(p?.data_golive),status=String(p?.status_golive||'');
 const future=project?Math.max(0,val(project.horas_planejadas)-val(project.horas_apontadas)):null;
 const billed=num(p?.apontadas_fat),notBilled=num(p?.apontadas_nfat),mix=billed!==null&&notBilled!==null?pct(notBilled,billed+notBilled):null;
 const avoid=future===null||mix===null?null:future*Math.min(reduction,mix)/100;
 return {date:date!==null&&!status.startsWith('Realizado')?iso(date):null,newDate:date!==null&&!status.startsWith('Realizado')?iso(date-days):null,extra:count*week*weeks,future,mix,avoid,cost:avoid!==null&&rate!==null&&rate>=0?avoid*rate:null,pending:project&&pendingKnown(project)?project.fat_pendente:null,prioritized:sum(overview.rank.slice(0,5).filter(pendingKnown),'fat_pendente')};
}
return {ACTIVE,num,val,sum,day,iso,ratio,pct,grave,active,key,pendingKnown,riskProxy,proxyKnown,overview,history,backtest,actionStats,capacity,finance,scenario,monthKey};
});
