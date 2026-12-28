'use strict';
// Minimal DOM contract test for navigation, search and details without network/browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const C=require('../assets/maestrai-intelligence-core.js'),V=require('../assets/maestrai-integrated-core.js');
class El{
 constructor(tag='div',txt=''){this.tagName=tag.toUpperCase();this._text=txt;this.children=[];this.attributes={};this.dataset={};this.listeners={};this.hidden=false;this.value='';this.open=false;this.nodeType=1;this.classList={toggle(){}};this.isConnected=true}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('')}
 set textContent(s){this._text=String(s);this.children=[]}
 append(...a){this.children.push(...a)}
 replaceChildren(...a){this.children=a;this._text=''}
 setAttribute(k,v){this.attributes[k]=String(v)}
 getAttribute(k){return this.attributes[k]||null}
 addEventListener(k,f){(this.listeners[k]||=[]).push(f)}
 querySelector(sel){if(sel==='span')return this.children.find(x=>x.tagName==='SPAN')||null;let m=sel.match(/\[data-tab="([^"]+)"\]/);if(m)return this.children.find(x=>x.dataset.tab===m[1])||null;return null}
 querySelectorAll(sel){return sel==='[role="tab"]'?this.children:[]}
 click(){const e={stopPropagation(){},preventDefault(){}};this.onclick?.(e);for(const f of this.listeners.click||[])f(e)}
 focus(){}
 showModal(){this.open=true}
 close(){this.open=false;for(const f of this.listeners.close||[])f({})}
}
const ids=['cockpit','evolucao','previsao','simulacao','visao','gps','frentes','encerramento','financeiro','faturavel','capacidade','agenda','fila','acoes','acessos'],groupsMap={executivo:ids.slice(0,4),portfolio:ids.slice(4,8),financas:ids.slice(8,10),pessoas:ids.slice(10,12),decisoes:ids.slice(12,14)},sections=ids.map(id=>Object.assign(new El('section'),{id,hidden:id!=='cockpit'})),area=[],groups=[],tabs=[];
for(const [g,list] of Object.entries(groupsMap)){
 const a=new El('button',g);a.dataset={v4Area:g,v4Default:list[0]};area.push(a);
 const group=new El();group.dataset.v4Group=g;group.setAttribute('aria-label',g);groups.push(group);
 for(const id of list){const t=new El('button',id);t.dataset.tab=id;t.addEventListener('click',()=>sections.forEach(s=>s.hidden=s.id!==id));tabs.push(t);group.append(t)}
}
const ac=new El('button','acessos');ac.dataset.tab='acessos';ac.hidden=true;tabs.push(ac);
const map=new Map(sections.map(x=>[x.id,x]));
for(const id of ['dash-root','v4-area-bar','v4-modal','v4-modal-content','v4-modal-title','v4-modal-kicker','v4-modal-close','v4-filter-status','v4-breadcrumb','v4-area-title','v4-pin-view','v4-search','v4-preferences','v4-meeting','v4-cockpit-tools','v4-digest','v4-risk-matrix','v4-learning','sel_fase','tab-acessos'])map.set(id,new El(id==='v4-modal'?'dialog':'div'));
map.set('tab-acessos',ac);map.get('v4-meeting').append(new El('span','Reunião'));
const A={projeto:'Águia',cliente:'Cliente Alfa',gp:'GP Uno',fase:'Em andamento',codigos:'ESTOURO',n_alertas:1,prioridade:10,pct_consumo:120,saldo_horas:-130,fat_pendente:2000},B={projeto:'Beta',cliente:'Cliente Beta',gp:'GP Dois',fase:'Homologação',codigos:'',n_alertas:0,pct_consumo:60,saldo_horas:40};
const raw=[{...A,horas_planejadas:100,horas_apontadas:120,saldo_horas_fat:-130},{...B,saldo_horas_fat:40}];const storage=new Map([['maestrai.v4.user%7Clideranca%7C',JSON.stringify({lastBase:'2026-12-01'})]]);
let filters={},actionKey=null,callbacks=[],queue=[],docEvents={};const doc={readyState:'complete',activeElement:null,getElementById:id=>map.get(id)||null,createElement:t=>new El(t),querySelectorAll:s=>s==='[data-v4-area]'?area:s==='[data-v4-group]'?groups:s==='.gp-tab[data-tab]'?tabs:s==='.gp-wrap > section.gp-sec'?sections:[],addEventListener:(k,f)=>{docEvents[k]=f}};
const w={GP_app:{perfil:{user_id:'user',papel:'lideranca'},dataBase:'2026-12-27',projetos:raw},dash:{params:()=>filters,data:k=>({status:'ok',data:k==='proj'?[A,B]:k==='sel'?[A,B].filter(r=>!filters.gp||r.gp===filters.gp):[]}),onData:f=>callbacks.push(f)},MI_core:C,MI4_core:V,MI4_intelligence:()=>({ready:true,historyStatus:'ok',fotos:[{...raw[0],data_base:'2026-12-01',pct_consumo:90,saldo_horas_fat:10}],mode:'local',actions:[]}),MI4_prepareAction:id=>{actionKey=id},addEventListener(){},dispatchEvent(){}};
const ctx={window:w,document:doc,MutationObserver:class{observe(){}},requestAnimationFrame:f=>queue.push(f),localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},Event:class{},location:{hash:'#cockpit'},console};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/maestrai-integrated.js'),'utf8'),ctx);
const flush=()=>{for(let i=0;queue.length;i++){assert(i<10,'render loops');queue.shift()()}};
const walk=(el,p)=>p(el)?el:el.children.map(x=>walk(x,p)).find(Boolean);
flush();assert.match(map.get('v4-digest').textContent,/Novos riscos/);assert.equal(groups.filter(g=>!g.hidden).length,1);
for(const a of area){a.click();flush();const g=a.dataset.v4Area;assert.equal(a.getAttribute('aria-current'),'page');for(const id of groupsMap[g]){tabs.find(x=>x.dataset.tab===id).click();flush();assert.equal(sections.find(x=>!x.hidden).id,id)}}
filters.gp='GP Um';w.MI4_refresh();flush();assert.match(map.get('v4-filter-status').textContent,/GP Um/);
assert.equal(w.MI4_openProject('NÃO AUTORIZADO'),false);assert.equal(w.MI4_openProject('Águia'),true);assert.match(map.get('v4-modal-content').textContent,/Horas planejadas100 h/);assert.match(map.get('v4-modal-content').textContent,/Projeto autorizado, fora do filtro atual/);
const act=walk(map.get('v4-modal-content'),e=>e.tagName==='BUTTON'&&e.textContent.includes('Criar ação'));assert(act);act.click();assert.equal(actionKey,'Águia');
map.get('v4-search').click();const inp=walk(map.get('v4-modal-content'),e=>e.tagName==='INPUT');inp.value='Cliente Beta';for(const fn of inp.listeners.input)fn();assert.match(map.get('v4-modal-content').textContent,/Beta/);assert(!map.get('v4-modal-content').textContent.includes('Águia'));
console.log('PASS: V4 DOM contract — five active areas, 14 routes, preserved filters, 360°, authorized search, action connection and historical digest.');
