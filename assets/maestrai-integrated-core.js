/* V4 pure read-only helpers; authorized rows are supplied by existing portal. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./maestrai-intelligence-core.js'):root.MI_core);if(typeof module==='object'&&module.exports)module.exports=api;else root.MI4_core=api;})(typeof window!=='undefined'?window:this,function(C){
'use strict';
const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const phases=[...C.ACTIVE];
function search(rows,q){const parts=normalize(q).split(/\s+/).filter(Boolean);return rows.filter(r=>parts.every(p=>normalize([r.projeto,r.cliente,r.gp,r.fase].join(' ')).includes(p))).sort((a,b)=>(b.prioridade||0)-(a.prioridade||0)||String(a.projeto).localeCompare(String(b.projeto),'pt-BR'));}
function matrix(rows){
 const active=rows.filter(C.active),groups=new Map();
 for(const r of active){const gp=r.gp||'(sem GP)',phase=r.fase; if(!groups.has(gp))groups.set(gp,[]);groups.get(gp).push(r)}
 const result=[...groups].sort((a,b)=>a[0].localeCompare(b[0],'pt-BR')).map(([gp,list])=>({gp,cells:phases.map(phase=>{const all=list.filter(r=>r.fase===phase);return {phase,all,critical:all.filter(C.grave)}})}));
 return {phases,groups:result};
}
function digest(rows,snapshots,previous,base){
 if(!previous)return {status:'first'};
 if(!base||C.day(previous)===null||C.day(base)===null)return {status:'unavailable'};
 if(C.day(previous)===C.day(base))return {status:'same'};
 if(C.day(previous)>C.day(base))return {status:'unavailable'};
 const byKey=new Map(snapshots.filter(x=>String(x.data_base).slice(0,10)===String(previous).slice(0,10)).map(x=>[C.key(x),x]));
 if(!byKey.size)return {status:'unavailable'};
 const out={status:'ok',paired:0,recovered:[],entered:[],closed:[],currentOnly:0,prior:previous,base};
 // Only compare currently authorized, currently selected project rows.
 for(const r of rows){const p=byKey.get(C.key(r)); if(!p){out.currentOnly++;continue}
  if(C.active(p)&&r.fase==='Encerrado')out.closed.push(r);
  const now={pct_consumo:r.pct_consumo,saldo_horas_fat:r.saldo_horas};
  if(!C.active(p)||!C.active(r)||!C.proxyKnown(p)||!C.proxyKnown(now))continue;
  out.paired++;
  if(C.riskProxy(p)&&!C.riskProxy(now))out.recovered.push(r);
  if(!C.riskProxy(p)&&C.riskProxy(now))out.entered.push(r);
 }
 return out;
}
function capacityGrid(agenda,selected,params,provided,role){
 const months=[...new Set(agenda.map(r=>C.monthKey(r.mes)).filter(m=>m&&m>=selected))].sort().slice(0,6);
 const caps=months.map(m=>C.capacity(agenda,m,params,provided,role));
 const total=new Map();for(const cap of caps)for(const p of cap.persons)total.set(p.name,(total.get(p.name)||0)+p.total);
 const names=[...total].sort((a,b)=>b[1]-a[1]).slice(0,12).map(x=>x[0]);
 return {months,people:total.size,rows:names.map(name=>({name,cells:caps.map((c,i)=>{const p=c.persons.find(x=>x.name===name);if(!p)return {month:months[i],total:null,cap:null,pct:null,tone:'none'};return {month:months[i],total:p.total,cap:p.cap,pct:p.cap>0?p.total/p.cap*100:null,tone:p.cap===null?'unknown':p.total>p.cap?'bad':p.cap===0||p.total>=p.cap*.85?'warn':'ok'}})}))};
}
return {normalize,search,matrix,digest,capacityGrid};
});
