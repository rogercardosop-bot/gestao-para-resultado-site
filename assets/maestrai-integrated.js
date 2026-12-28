/* MaestrAI Integrated Intelligence V4 — presentation, routing and insights only.
   Data authority remains the existing authenticated GP_app/dash and MI V3. */
(function(){
'use strict';
function init(){
const C=window.MI_core,V=window.MI4_core,$=id=>document.getElementById(id);if(!C||!V||!$('v4-area-bar'))return;
const root=$('dash-root'),modal=$('v4-modal'),content=$('v4-modal-content');
const apps=[...document.querySelectorAll('[data-v4-area]')],groups=[...document.querySelectorAll('[data-v4-group]')],tabs=[...document.querySelectorAll('.gp-tab[data-tab]')],business=tabs.filter(t=>t.dataset.tab!=='acessos'),sections=[...document.querySelectorAll('.gp-wrap > section.gp-sec')];
const lookup=id=>tabs.find(t=>t.dataset.tab===id),groupFor=id=>groups.find(g=>g.querySelector('[data-tab="'+id+'"]')),active=()=>sections.find(s=>!s.hidden)?.id||'cockpit';
const E=(t,cl,txt)=>{const e=document.createElement(t);if(cl)e.className=cl;if(txt!==undefined&&txt!==null)e.textContent=String(txt);return e};
const B=(txt,fn,cl='v4-tool')=>{let e=E('button',cl,txt);e.type='button';e.onclick=fn;return e};
function add(el,...kids){el.append(...kids.flat().filter(Boolean));return el}
const n=v=>C.num(v),num=v=>n(v)===null?'—':n(v).toLocaleString('pt-BR',{maximumFractionDigits:1}),hours=v=>n(v)===null?'—':num(v)+' h',pct=v=>n(v)===null?'—':num(v)+'%',money=v=>n(v)===null?'—':n(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),date=v=>C.day(v)===null?'—':String(v).slice(0,10).split('-').reverse().join('/');
function data(key){let d=window.dash?.data(key);return d?.status==='ok'&&Array.isArray(d.data)?d.data:[]}
const authRows=()=>window.GP_app&&!root.hidden?data('proj'):[];
const selected=()=>data('sel'),info=()=>window.MI4_intelligence?.()||{},profile=()=>window.GP_app?.perfil||{};
const key=()=>{const p=profile();return p.user_id||p.email||p.nome?'maestrai.v4.'+encodeURIComponent([p.user_id||p.email||p.nome,p.papel,p.gp_nome].join('|')):null};
function read(){try{return key()?JSON.parse(localStorage.getItem(key())||'{}')||{}:{}}catch{return {}}}
function save(p){try{if(!key())return false;localStorage.setItem(key(),JSON.stringify(p));return true}catch{return false}}
let prefs={},prior=null,sessionInitialized=false,queued=false,modalMode='',lastFocus=null,meeting=false,lastArea={};
const perspectives={
 ceo:{name:'CEO',headline:'Resultado e exposição',items:['cockpit','financeiro','evolucao','previsao']},
 director:{name:'Diretoria',headline:'Performance e desvios',items:['cockpit','evolucao','financeiro','previsao']},
 gpp:{name:'GPP',headline:'Saúde, capacidade e carteira',items:['visao','gps','capacidade','fila']},
 gp:{name:'GP',headline:'Execução e prioridades',items:['fila','acoes','agenda','encerramento']}
};
function perspective(){return profile().papel==='gp'?'gp':perspectives[prefs.perspective]?prefs.perspective:'gpp'}
function storedViews(){return Array.isArray(prefs.views)?prefs.views.filter(id=>business.some(t=>t.dataset.tab===id)):[]}
function storedProjects(){return Array.isArray(prefs.projects)?prefs.projects.filter(x=>typeof x==='string'):[]}
function message(txt){$('v4-filter-status').textContent=txt}
function route(id){const t=lookup(id);if(!t||id==='acessos'&&t.hidden)return false;t.click();sync();return true}
function sync(){
 const id=active(),g=groupFor(id),area=g?.dataset.v4Group;groups.forEach(x=>x.hidden=x!==g);apps.forEach(b=>b.setAttribute('aria-current',b.dataset.v4Area===area?'page':'false'));
 if(area)lastArea[area]=id;
 const name=apps.find(b=>b.dataset.v4Area===area)?.textContent.trim()||'Conta e administração';
 $('v4-area-title').textContent=name;$('v4-breadcrumb').textContent=name+' / '+(lookup(id)?.textContent.trim()||id);
 $('v4-pin-view').hidden=id==='acessos';const pin=storedViews().includes(id);$('v4-pin-view').textContent=pin?'★ Tela favorita':'☆ Favoritar tela';$('v4-pin-view').setAttribute('aria-pressed',String(pin));
 const p=window.dash?.params()||{},applied=[p.gp?'GP: '+p.gp:'Todos os GPs autorizados',p.fase?'Fase: '+p.fase:'',p.faixa?'Consumo: '+p.faixa:''].filter(Boolean).join(' · ');
 message(id==='acessos'?'':id==='agenda'||id==='capacidade'?applied+' · Agenda/capacidade: apenas GP e período; fase e consumo não se aplicam.':id==='previsao'||id==='gps'?applied+' · Esta visão usa GP e fase; faixa de consumo não se aplica.':applied);
 if(id==='agenda'&&$('sel_fase'))$('sel_fase').disabled=true;else if($('sel_fase'))$('sel_fase').disabled=false;
}
function openModal(title,kicker,mode){if(!modal.open){lastFocus=document.activeElement;modal.showModal()}modalMode=mode; $('v4-modal-title').textContent=title;$('v4-modal-kicker').textContent=kicker;content.replaceChildren();content.scrollTop=0;return content}
function close(){if(modal.open)modal.close()}
modal.addEventListener('close',()=>{modalMode='';if(lastFocus?.isConnected)lastFocus.focus();lastFocus=null});
$('v4-modal-close').onclick=close;
function field(label,value){return add(E('div','v4-field'),E('span','',label),E('strong','',value||'—'))}
function section(title,...children){return add(E('section','v4-detail-card'),E('h3','',title),...children)}
function projectList(list,{limit=100}={}){
 const box=E('div','v4-result-list');
 const ordered=list.slice().sort((a,b)=>(b.prioridade||0)-(a.prioridade||0));
 for(const r of ordered.slice(0,limit)){const b=B('',()=>openProject(r.projeto),'v4-result');add(b,add(E('span',''),E('strong','',r.projeto),E('small','',[r.cliente,r.gp,r.fase].filter(Boolean).join(' · '))),E('span','v4-result-status',C.grave(r)?'Crítico':'Abrir 360°'));box.append(b)}
 if(!ordered.length)box.append(E('p','v4-muted','Nenhum projeto encontrado.'));
 if(ordered.length>limit)box.append(E('p','v4-muted','Mostrando '+limit+' de '+ordered.length+'. Refine a busca para localizar outros projetos.'));
 return box;
}
function openList(title,rows,desc){const out=openModal(title,'Diagnóstico integrado','list');add(out,E('p','v4-muted',desc||rows.length+' projetos no recorte autorizado.'),projectList(rows));}
function pinProject(id){let next=storedProjects(),has=next.includes(id);prefs.projects=has?next.filter(k=>k!==id):next.concat(id);return save(prefs)}
function openProject(id){
 const row=authRows().find(r=>r.projeto===id);if(!row)return false;
 const raw=(window.GP_app.projetos||[]).find(r=>r.projeto===id)||{},mi=info(),al=window.GP_aloc?.[id],tend=window.GP_tend?.map?.[id],inside=selected().some(r=>r.projeto===id);
 const out=openModal(row.projeto,'Projeto 360° · '+(row.gp||'Sem GP'),'project');
 const badge=E('span','v4-status '+(C.grave(row)?'bad':'ok'),C.grave(row)?'Risco grave':row.n_alertas?'Com alertas':'Sem risco grave registrado');
 const fav=B(storedProjects().includes(id)?'★ Favorito':'☆ Favoritar projeto',()=>{const success=pinProject(id);fav.textContent=success?(storedProjects().includes(id)?'★ Favorito':'☆ Favoritar projeto'):'Não foi possível salvar';refresh()},'v4-tool');fav.setAttribute('aria-label','Favoritar projeto');
 const action=B(inside?'Criar plano de ação':'Criar ação · ajustar filtros',()=>{close();window.MI4_prepareAction?.(id)},'v4-tool primary');
 add(out,add(E('div','v4-flex'),badge,E('span','v4-muted',[row.cliente,row.fase,'Saúde: '+(row.saude||'—')].filter(Boolean).join(' · ')),fav,action),
  !inside?E('p','v4-note','Projeto autorizado, fora do filtro atual. Nenhum filtro foi alterado. Criar ação ajustará GP/fase/consumo para incluí-lo.'):null,
  add(E('div','v4-project-grid'),field('Horas planejadas',hours(raw.horas_planejadas)),field('Horas consumidas',hours(raw.horas_apontadas)),field('Saldo faturável',hours(raw.saldo_horas_fat)),field('Consumo',pct(raw.pct_consumo)),field('Valor do projeto',money(raw.valor_projeto)),field('Pendente',C.pendingKnown(row)?money(row.fat_pendente):'Não informado'),field('Início',date(raw.inicio)),field('Término atual',date(raw.termino)),field('Término original',date(raw.termino_original)),field('Go-live',date(raw.data_golive)),field('Status do go-live',raw.status_golive),field('Avanço efetivo',pct(raw.pct_efetivo))),
  section('Diagnóstico e próxima decisão',E('p','',row.alertas||'Nenhum alerta registrado nas regras existentes.'),E('p','',row.acao||'Acompanhar situação do projeto.'),E('p','v4-muted',row.resumo||'Sem acompanhamento registrado.'),row.qualidade?E('p','v4-note','Qualidade do dado: '+row.qualidade):null),
  section('Agenda vinculada ao projeto',al?.projetos_conecta?.length?add(E('div','v4-project-grid'),field('Horas futuras',hours(al.horas_futuras)),field('Consultores futuros',num(al.consultores_futuros)),field('Situação',al.situacao)):E('p','v4-muted','Sem vínculo de agenda confirmado para este projeto.'),(al?.detalhe||[]).length?add(E('ul','v4-resource-list'),al.detalhe.map(x=>E('li','',x.consultor+' · '+hours(x.horas)+' ('+hours(x.futuras)+' futuras)'))):null,B('Abrir agenda autorizada',()=>{close();route('agenda')},'v4-tool')),
  section('Evolução histórica',projectHistory(id,raw,mi),tend&&window.GP_tend?.ref?E('p','v4-muted','Tendência existente: referência '+date(window.GP_tend.ref)+'.'):null),
  section('Planos de ação',actionsFor(id,mi),E('p','v4-muted',mi.mode==='local'?'Registro local do navegador; não compartilhado.':mi.mode==='shared'?'Registro compartilhado conforme permissões.':'Registro ainda indisponível.')));
 return true;
}
window.MI4_openProject=openProject;
function projectHistory(id,raw,mi){
 if(mi.historyStatus!=='ok')return E('p','v4-muted','Histórico ainda indisponível.');const at=new Map((mi.fotos||[]).filter(r=>r.projeto===id&&C.day(r.data_base)!==null&&C.day(r.data_base)<=C.day(window.GP_app.dataBase)).map(r=>[String(r.data_base).slice(0,10),r]));
 if(window.GP_app.dataBase)at.set(String(window.GP_app.dataBase).slice(0,10),{...raw,data_base:window.GP_app.dataBase});
 const rows=[...at].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,8);
 if(rows.length<2)return E('p','v4-muted','Ainda não há duas cargas comparáveis.');
 const t=E('table','v4-table'); const head=add(E('thead'),add(E('tr'),['Data-base','Fase','Horas apontadas','Consumo','Pendente'].map(s=>E('th','',s)))); const body=E('tbody'); for(const [d,x] of rows) body.append(add(E('tr'),[date(d),x.fase||'—',hours(x.horas_apontadas),pct(x.pct_consumo),money(x.fat_pendente)].map(s=>E('td','',s)))); return add(E('div','v4-scroll'),add(t,head,body));
}
function actionsFor(id,mi){
 const arr=(mi.actions||[]).filter(a=>a.project_key===id);if(!arr.length)return E('p','v4-muted',['local','shared'].includes(mi.mode)?'Nenhum plano de ação vinculado.':'Aguardando registro de ações.');
 return add(E('ul','v4-resource-list'),arr.map(a=>E('li','',[a.description,a.owner,date(a.due_date),({aberta:'Aberta',andamento:'Em andamento',bloqueada:'Bloqueada',concluida:'Concluída'})[a.status]||a.status,a.evidence?'Evidência: '+a.evidence:''].filter(Boolean).join(' · '))));
}
function launchSearch(){
 if(!window.GP_app||root.hidden)return;
 const out=openModal('Busca global','Projetos, clientes, GPs e telas','search'),input=E('input','v4-search-input');input.type='search';input.placeholder='Ex.: cliente, projeto, gerente ou tela';input.setAttribute('aria-label','Pesquisar');
 const results=E('div','v4-search-results');
 function draw(){const q=input.value.trim(),all=authRows(),matches=V.search(all,q);results.replaceChildren();
  const views=business.filter(t=>q?V.normalize(t.textContent+' '+(groupFor(t.dataset.tab)?.getAttribute('aria-label')||'')).includes(V.normalize(q)):storedViews().includes(t.dataset.tab));
  if(views.length)add(results,E('h3','',q?'Telas encontradas':'Suas telas favoritas'),add(E('div','v4-flex'),views.map(t=>B(t.textContent.trim(),()=>{close();route(t.dataset.tab)}))));
  const favorites=all.filter(r=>storedProjects().includes(r.projeto));
  if(!q&&favorites.length)add(results,E('h3','','Projetos favoritos'),projectList(favorites));
  add(results,E('h3','',q?matches.length+' projetos encontrados':'Projetos prioritários da carteira autorizada'),projectList(matches,{limit:q?80:12}));
 }
 input.addEventListener('input',draw);out.append(input,results);draw();input.focus();
}
function preferences(){
 if(!window.GP_app||root.hidden)return;let out=openModal('Preferências','Personalização da experiência','preferences'),sel=E('select','v4-search-input');
 const options=profile().papel==='gp'?['gp']:Object.keys(perspectives);
 options.forEach(k=>{let o=E('option','',perspectives[k].name);o.value=k;sel.append(o)});sel.value=perspective();
 const status=E('p','v4-muted');sel.onchange=()=>{prefs.perspective=sel.value;status.textContent=save(prefs)?'Preferência salva neste navegador.':'Não foi possível salvar neste navegador.';refresh()};
 add(out,section('Perspectiva de leitura',E('p','v4-muted','Personaliza somente os atalhos do cockpit. A permissão e os dados autorizados continuam sendo os do seu perfil de acesso.'),sel,status),section('Favoritos',E('p','v4-muted','Favoritos são pessoais e ficam neste navegador.'),B('Abrir favoritos e busca',launchSearch),B('Limpar favoritos',()=>{prefs.views=[];prefs.projects=[];status.textContent=save(prefs)?'Favoritos removidos.':'Não foi possível salvar.';sync();refresh()})));
}
function renderCockpitTools(){
 let target=$('v4-cockpit-tools');target.replaceChildren();if(!window.GP_app)return;
 let p=perspectives[perspective()];const favs=storedViews().map(lookup).filter(Boolean);
 const shortcuts=p.items.map(id=>id==='financas'?'financeiro':id).map(lookup).filter(Boolean);
 const pins=authRows().filter(r=>storedProjects().includes(r.projeto));
 add(target,add(E('div','v4-flex v4-perspective'),add(E('div','v4-perspective-title'),E('small','','Perspectiva '+p.name),E('strong','',p.headline)),...shortcuts.map(t=>B(t.textContent.trim(),()=>route(t.dataset.tab))),B('Alterar visão',preferences)));
 if(favs.length||pins.length)add(target,add(E('div','v4-flex v4-favorites'),E('strong','','Favoritos'),...favs.map(t=>B(t.textContent.trim(),()=>route(t.dataset.tab))),...pins.slice(0,6).map(r=>B(r.projeto,()=>openProject(r.projeto))),pins.length>6?B('Ver todos',launchSearch):null));
}
function renderDigest(){
 const host=$('v4-digest'),mi=info(),base=window.GP_app?.dataBase;host.replaceChildren();if(!base)return;
 const box=add(E('article','v4-insight'),add(E('div','v4-flex'),E('h3','','O que mudou desde seu último acesso?'),E('span','v4-label','Comparação de cargas')));
 if(!prior){box.append(E('p','v4-muted','Primeiro acesso desta versão neste navegador. A data-base atual será usada como referência na próxima sessão.'));host.append(box);return}
 if(mi.historyStatus==='loading'||!mi.ready){box.append(E('p','v4-muted','Carregando histórico autorizado…'));host.append(box);return}
 const raw=new Map((window.GP_app.projetos||[]).map(r=>[r.projeto,r])); const comparable=selected().map(r=>({...r,pct_consumo:raw.get(r.projeto)?.pct_consumo,saldo_horas:raw.get(r.projeto)?.saldo_horas_fat})); const d=V.digest(comparable,mi.fotos||[],prior,base);
 if(d.status!=='ok'){box.append(E('p','v4-muted',d.status==='same'?'A data-base permanece em '+date(base)+'. Alterações dentro da mesma carga não são detectadas.':'Não há foto histórica da última data-base ('+date(prior)+') disponível no histórico autorizado.'));host.append(box);return}
 const cards=[['Novos riscos',d.entered,'bad'],['Recuperados',d.recovered,'ok'],['Encerramentos observados',d.closed,'neutral']];
 add(box,E('p','v4-muted',date(prior)+' → '+date(base)+' · '+d.paired+' projetos ativos comparáveis; '+d.currentOnly+' sem par na carga anterior do recorte. Risco = consumo acima de 100% ou saldo inferior a −100 h (proxy).'),add(E('div','v4-insight-grid'),cards.map(([label,rows,tone])=>add(B('',()=>openList(label,rows,'Mudança observada entre as duas cargas autorizadas.'),'v4-insight-cell '+tone),E('small','',label),E('strong','',d.paired===0&&label!=='Encerramentos observados'?'N/D':String(rows.length)),E('span','','Ver projetos →')))),B('Analisar metas e histórico',()=>route('evolucao')));host.append(box);
}
function renderLearning(){
 const host=$('v4-learning');if(!host||active()!=='acoes')return;host.replaceChildren();const mi=info();
 const box=add(E('article','mi-card'),E('h2','','Lições e padrões de intervenção'),E('p','mi-muted','Aprendizado a partir de ações registradas e evidências de conclusão, sem atribuir causalidade ao resultado.'));
 if(!['local','shared'].includes(mi.mode)){host.append(add(box,E('p','v4-muted','Registro de ações indisponível no momento.')));return}
 const rows=selected(),byKey=new Map(rows.map(r=>[r.projeto,r])),actions=(mi.actions||[]).filter(a=>byKey.has(a.project_key)),groups=new Map();
 for(const a of actions){const cat=a.category||'Sem categoria';if(!groups.has(cat))groups.set(cat,[]);groups.get(cat).push(a)}
 const repeated=[...groups].filter(([_,a])=>a.length>=2).sort((a,b)=>b[1].length-a[1].length);
 const evidence=actions.filter(a=>a.status==='concluida'&&String(a.evidence||'').trim()).sort((a,b)=>String(b.completed_at||'').localeCompare(String(a.completed_at||''))).slice(0,5);
 if(repeated.length){add(box,E('h3','','Categorias com ações repetidas'),add(E('div','v4-flex'),repeated.map(([name,a])=>B(name+' · '+a.length+' registros',()=>openList(name,[...new Set(a.map(x=>x.project_key))].map(k=>byKey.get(k)).filter(Boolean),'Projetos com ações registradas nesta categoria; repetição não implica erro.')))))}else box.append(E('p','v4-muted','Nenhuma categoria com dois ou mais registros neste recorte.'));
 if(evidence.length)add(box,E('h3','','Evidências recentes de conclusão'),add(E('div','v4-result-list'),evidence.map(a=>add(E('div','v4-detail-card'),B(a.project_key,()=>openProject(a.project_key)),E('p','',a.description),E('p','v4-muted',a.evidence)))));else box.append(E('p','v4-muted','Ainda não há evidências de ações concluídas no recorte.'));
 if(mi.mode==='local')box.append(E('p','v4-note','Ações e aprendizados locais não são compartilhados até ativar o registro no Supabase.'));host.append(box);
}
function renderRisk(){
 const host=$('v4-risk-matrix');if(!host||active()!=='visao')return;host.replaceChildren();const mx=V.matrix(selected());if(!mx.groups.length)return;
 const t=E('table','v4-table v4-heat');const heading=add(E('tr'),E('th','','GP'),...mx.phases.map(x=>E('th','',x)));
 add(t,add(E('thead'),heading),add(E('tbody'),mx.groups.map(g=>add(E('tr'),E('th','',g.gp),...g.cells.map(c=>{let td=E('td');if(!c.all.length){td.textContent='—';return td}let b=B(c.critical.length+' / '+c.all.length,()=>openList(g.gp+' · '+c.phase,c.all,'Críticos: '+c.critical.length+' de '+c.all.length+' projetos ativos no recorte.'),'v4-heat-cell '+(c.critical.length?'bad':'ok'));b.title='Críticos / ativos; clique para consultar projetos';td.append(b);return td})))));
 host.append(add(E('article','gp-card v4-matrix'),E('h3','','Mapa de calor · riscos por GP e fase'),E('p','gp-sub','Projetos críticos / ativos, conforme as regras atuais do painel. Selecione uma célula para abrir os projetos sem perder seus filtros.'),add(E('div','v4-scroll'),t)));
}
window.MI4_capacityHeatmap=(params,role,month,agenda,provided,agendaOk)=>{
 const box=add(E('article','mi-card v4-matrix'),E('h2','','Mapa de calor de capacidade'),E('p','mi-muted','Até 6 meses disponíveis e 12 consultores com maior carga visível. Ocupação = agenda total visível ÷ capacidade líquida informada; sem capacidade, exibimos horas e não percentual.'));
 if(!agendaOk){box.append(E('p','v4-muted','Agenda ainda indisponível.'));return box}
 const m=V.capacityGrid(agenda,month,params,provided,role);if(!m.rows.length){box.append(E('p','v4-muted','Sem registros de carga no recorte.'));return box}
 const t=E('table','v4-table v4-heat');add(t,add(E('thead'),add(E('tr'),E('th','','Consultor'),m.months.map(x=>E('th','',x.slice(5)+'/'+x.slice(0,4))))),add(E('tbody'),m.rows.map(r=>add(E('tr'),E('th','',r.name),r.cells.map(c=>{const td=E('td');if(c.total===null){td.textContent='—';return td}let title=c.cap===null?hours(c.total)+' · N/D':c.pct===null?hours(c.total)+' / 0 h':pct(c.pct);const b=B(title,()=>window.MI4_capacityMonth?.(c.month),'v4-heat-cell '+c.tone);b.title=hours(c.total)+' agendadas; capacidade '+hours(c.cap)+'; abrir mês';td.append(b);return td})))));add(box,add(E('div','v4-scroll'),t),E('p','v4-muted','Cobertura: '+m.rows.length+' de '+m.people+' consultores com agenda no recorte dos meses apresentados. Clique para investigar o mês.'));return box;
};
function decorate(){
 if(!window.GP_app||root.hidden)return;
 const map=new Map(authRows().map(r=>[r.projeto,r]));
 // Existing project tables and fila cards preserve their normal click behavior; explicit 360° button added.
 const selectors='#fila tr[data-key], #fila article.fc[data-key], #encerramento tr[data-key], #faturavel tr[data-key], #dlg_alerta tr[data-key], #pv-projetos tr, #ag-proj tr';
 for(const el of document.querySelectorAll(selectors)){
  if(el.querySelector('[data-v4-project-button]'))continue;
  const cell=el.matches('tr')?el.querySelector('.gp-proj,.ag-nome'):el.querySelector('.fc-nome');if(!cell)continue;let id;try{id=el.dataset.key?decodeURIComponent(el.dataset.key):cell.textContent.trim()}catch{continue}if(!map.has(id))continue;
  const b=B('',e=>{e.stopPropagation();const dlg=el.closest('dialog');if(dlg?.open&&dlg!==modal)dlg.close();openProject(id)},'v4-project-link');b.dataset.v4ProjectButton='true';b.setAttribute('aria-label','Abrir projeto 360°: '+id);b.addEventListener('keydown',e=>e.stopPropagation());cell.append(b);
 }
}
function refresh(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;sync();if(!window.GP_app||root.hidden)return;initializeSession();if(active()==='cockpit'){renderCockpitTools();renderDigest()}renderRisk();renderLearning();decorate()})}
window.MI4_refresh=refresh;
function initializeSession(){if(sessionInitialized||!window.GP_app)return;sessionInitialized=true;prefs=read();prior=typeof prefs.lastBase==='string'?prefs.lastBase:null;const base=window.GP_app.dataBase;if(C.day(base)!==null){prefs.lastBase=String(base).slice(0,10);save(prefs)}if(active()==='acessos'&&profile().papel!=='admin')route('cockpit');sync()}
apps.forEach(b=>b.addEventListener('click',()=>route(lastArea[b.dataset.v4Area]||b.dataset.v4Default)));
tabs.forEach(t=>t.addEventListener('click',()=>{sync();refresh()}));
groups.forEach(g=>g.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const a=[...g.querySelectorAll('[role="tab"]')],i=a.indexOf(document.activeElement);if(i<0)return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?a.length-1:(i+(e.key==='ArrowRight'?1:-1)+a.length)%a.length;a[next].click();a[next].focus()}));
$('v4-search').onclick=launchSearch;$('v4-preferences').onclick=preferences;
$('v4-pin-view').onclick=()=>{const id=active();if(!business.some(t=>t.dataset.tab===id))return;const a=storedViews();prefs.views=a.includes(id)?a.filter(x=>x!==id):a.concat(id);if(!save(prefs))message('Não foi possível salvar o favorito neste navegador.');sync();refresh()};
$('v4-meeting').onclick=()=>{meeting=!meeting;root.classList.toggle('v4-meeting',meeting);$('v4-meeting').setAttribute('aria-pressed',String(meeting));$('v4-meeting').querySelector('span').textContent=meeting?'Sair da reunião':'Reunião';window.dispatchEvent(new Event('resize'))};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!root.hidden&&window.GP_app){e.preventDefault();launchSearch()}if(e.key==='Escape'&&meeting&&!modal.open)$('v4-meeting').click()});
window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(business.some(t=>t.dataset.tab===id)||id==='acessos'&&!$('tab-acessos').hidden)route(id)});
new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['hidden']});
sections.forEach(s=>new MutationObserver(refresh).observe(s,{attributes:true,attributeFilter:['hidden']}));
 // Observe only generated source containers, not V4 containers; avoids feedback loops.
 document.querySelectorAll('#fila_cards,[data-draw="fila"],[data-draw="enc_tab"],[data-draw="top_nfat"],#dlg_alerta tbody,#pv-projetos,#ag-proj').forEach(el=>new MutationObserver(ms=>{if(ms.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&(n.matches('tr[data-key], tr:has(>.ag-nome), .fc-band, article.fc')))))refresh()}).observe(el,{childList:true,subtree:true}));
window.dash?.onData(()=>refresh());document.addEventListener('gp:pronto',()=>{initializeSession();refresh()});initializeSession();refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
