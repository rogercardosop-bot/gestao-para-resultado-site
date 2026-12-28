/* Conciliação da carteira: somente a base carregada e autorizada, sem modificar o KPI original. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else{root.MI_Reconcile=api;api.init(root)}})(typeof window!=='undefined'?window:this,function(){
'use strict';
const phases=new Set(['Em planejamento','Em andamento','Homologação','Em encerramento','Paralisado']);
const identity=r=>JSON.stringify([String(r.projeto||''),String(r.fase||''),String(r.gp||'(sem GP)')]);
function technical(r){const n=Number(r.horas_totais);return Number.isFinite(n)&&n>=999999}
function reconcile(raw,sel,params={}){
 const matched=new Map();
 for(const r of sel.filter(r=>r.ativo===true)){const k=identity(r);matched.set(k,(matched.get(k)||0)+1)}
 const outside=[];let included=0;
 for(const r of raw){
  const k=identity(r),fase=String(r.fase||''),gp=String(r.gp||'(sem GP)');
  if(!technical(r)&&phases.has(fase)&&(matched.get(k)||0)>0){matched.set(k,matched.get(k)-1);included++;continue}
  let reason,category;
  if(technical(r)){category='technical';reason='Fora da regra de análise: horas totais ≥ 999.999'}
  else if(!phases.has(fase)){category='inactive';reason=fase?fase+' · fase não ativa':'Fase não informada'}
  else{category='filter';const reasons=[];if(params.gp&&params.gp!==gp)reasons.push('GP');if(params.fase&&params.fase!==fase)reasons.push('fase');if(params.faixa)reasons.push('faixa de consumo');reason='Fora do recorte'+(reasons.length?' ('+reasons.join(', ')+')':' ou divergência de identificação')}
  outside.push({project:String(r.projeto||'(sem nome na base)'),phase:fase||'Não informada',gp,reason,category,linked:!technical(r)&&!!r.projeto});
 }
 const active=sel.filter(r=>r.ativo===true).length,valid=included===active&&raw.length===active+outside.length;
 const sorted=outside.sort((a,b)=>({inactive:0,technical:1,filter:2}[a.category]-({inactive:0,technical:1,filter:2}[b.category]))||a.project.localeCompare(b.project,'pt-BR'));
 return {total:raw.length,active,included,outside:sorted,valid,counts:{inactive:sorted.filter(r=>r.category==='inactive').length,technical:sorted.filter(r=>r.category==='technical').length,filter:sorted.filter(r=>r.category==='filter').length}};
}
function init(w){
 const doc=w.document;if(!doc)return;let signature=null,queued=false;
 const E=(tag,cls,txt)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
 const num=n=>n.toLocaleString('pt-BR');
 function row(p){const item=E('li','rec-item');if(p.linked&&typeof w.MI4_openProject==='function'){const b=E('button','rec-project',p.project);b.type='button';b.addEventListener('click',()=>w.MI4_openProject(p.project));item.append(b)}else item.append(E('strong','rec-project-name',p.project));item.append(E('small','rec-reason',p.reason+' · '+p.gp));return item}
 function render(){
  const host=doc.getElementById('rec-carteira'),app=w.GP_app;if(!host||!app||!Array.isArray(app.projetos))return;
  const sel=w.dash?.data('sel'),kpi=w.dash?.data('kpi');if(sel?.status!=='ok'||!Array.isArray(sel.data)||kpi?.status!=='ok'||!kpi.data?.[0])return;
  const d=reconcile(app.projetos,sel.data,w.dash.params()||{}),official=kpi.data[0].ativos;
  const key=JSON.stringify([d,official,app.dataBase]);if(key===signature)return;signature=key;
  host.hidden=false;host.replaceChildren();
  const top=E('div','rec-total');top.append(E('span','rec-label','Total da carteira'),E('strong','rec-total-value',num(d.total)));host.append(top);
  host.append(E('div','rec-caption',app.perfil?.papel==='gp'?'Base autorizada do seu GP':'Base completa autorizada nesta sessão'));
  if(!d.valid||official!==d.active){host.append(E('p','rec-warning','Não foi possível conciliar os registros com o KPI original. Confira a identificação dos projetos e a carga.'));return}
  const counts=E('div','rec-counts');counts.append(E('span','rec-count',num(d.active)+' ativos no recorte'),E('span','rec-count rec-out',num(d.outside.length)+' fora do indicador'));host.append(counts);
  if(!d.outside.length){host.append(E('p','rec-caption','Todos os projetos da base integram este indicador.'));return}
  host.append(E('strong','rec-label','Fora do indicador'));
  const reasons=[d.counts.inactive?d.counts.inactive+' fase não ativa':null,d.counts.technical?d.counts.technical+' regra de horas':null,d.counts.filter?d.counts.filter+' fora do recorte':null].filter(Boolean);
  host.append(E('p','rec-caption',reasons.join(' · ')));
  const list=E('ul','rec-list');d.outside.slice(0,5).forEach(p=>list.append(row(p)));host.append(list);
  if(d.outside.length>5){const more=E('details','rec-more'),summary=E('summary','', 'Ver mais '+num(d.outside.length-5)+' projeto(s)'),rest=E('ul','rec-list');d.outside.slice(5).forEach(p=>rest.append(row(p)));more.append(summary,rest);host.append(more)}
 }
 function schedule(){if(queued)return;queued=true;w.requestAnimationFrame(()=>{queued=false;render()})}
 function start(){w.dash?.onData(schedule);doc.addEventListener('gp:pronto',schedule);schedule()}
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start);else start();
}
return {reconcile,init};});
