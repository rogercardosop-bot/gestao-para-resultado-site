'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element{
 constructor(tag,cls=''){this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.listeners={};this.style={setProperty(){}};this.className=cls;this.textContent='';this.value='';this.hidden=false;this.dataset={};}
 append(...children){this.children.push(...children);if(this.tagName==='SELECT'&&this.children.length===1)this.value=this.children[0].value;}
 appendChild(child){this.append(child);return child}
 replaceChildren(...children){this.children=[];this.append(...children)}
 setAttribute(k,v){this.attributes[k]=v;}
 addEventListener(k,callback){this.listeners[k]=callback}
 get firstChild(){return this.children[0]}
 click(){if(this.listeners.click)this.listeners.click({preventDefault(){}})}
 closest(){return null}
}
const ids=['cockpit','acoes','evolucao','financeiro','capacidade','simulacao'],nodes=new Map();
nodes.set('dash-root',new Element('div'));ids.forEach(x=>{nodes.set(x,new Element('section'));nodes.get(x).hidden=x!=='cockpit';nodes.set('mi-'+x,new Element('div'))});
const doc={activeElement:null,createElement:t=>new Element(t),getElementById:id=>nodes.get(id)||null,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};
const raw=[{projeto:'A',gp:'GP',fase:'Em andamento',horas_planejadas:100,horas_apontadas:120,pct_consumo:120,saldo_horas_fat:-150,apontadas_fat:90,apontadas_nfat:30,fat_pendente:2000,valor_projeto:5000,termino:'2026-12-25',inicio:'2026-08-01',pct_efetivo:70,data_golive:'2027-01-02',status_golive:'Pendente'}];
const rows=raw.map(r=>({...r,ativo:true,na_fila:true,codigos:'ESTOURO,VENCIDO',n_alertas:2,prioridade:10,score:8,n_qual:0,saldo_horas:r.saldo_horas_fat,fat_pendente_nulo:false,acao:'Revisar escopo'}));
const data={sel:rows,proj:rows};
let onData,stored=new Map();
const dash={data:n=>({status:'ok',data:data[n]||[]}),params:()=>({}),onData:fn=>{onData=fn}};
function query(tab){let q={table:tab,select(){return this},gte(){return this},order(){return this},limit(){return Promise.resolve({data:[{data_ref:'2026-12-27'}]})}};return q}
const app={perfil:{email:'test@example.invalid',papel:'lideranca'},projetos:raw,dataBase:'2026-12-27',sb:{from:query}};
const window={GP_app:app,GP_lerTudo:async fn=>{const q=fn();if(q.table==='maestrai_acoes')return {error:{code:'PGRST205'}};if(q.table==='agenda')return{data:[{gp:'GP',profissional:'P',mes:'2026-12-01',horas:80,origem:'projeto'}]};return {data:[]}},dash,GP_showTab:id=>ids.forEach(x=>nodes.get(x).hidden=x!==id),scrollTo(){},MI_core:require('../assets/maestrai-intelligence-core.js')};
const errors=[];let ctx={window,document:doc,dash,Node:Element,MutationObserver:class{observe(){}},requestAnimationFrame:f=>setImmediate(f),localStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v)},crypto:require('crypto').webcrypto,console:{error:(...args)=>errors.push(args),warn(){}},Event:class{},setTimeout,URL,Blob};
vm.runInNewContext(fs.readFileSync(require('path').join(__dirname,'../assets/maestrai-intelligence.js'),'utf8'),ctx);
const wait=()=>new Promise(r=>setTimeout(r,10));
const walk=(root,test)=>{if(test(root))return root;for(const c of root.children){const found=walk(c,test);if(found)return found}return null};
(async()=>{await wait();for(const id of ids){window.GP_showTab(id);onData();await wait();const n=nodes.get('mi-'+id);assert(n.children.length>0,id);assert(!walk(n,e=>String(e.textContent).includes('Não foi possível montar')),id+' render');}
 window.GP_showTab('cockpit');onData();await wait();let btn=walk(nodes.get('mi-cockpit'),e=>e.tagName==='BUTTON'&&e.textContent==='Criar ação');assert(btn);btn.click();await wait();
 let root=nodes.get('mi-acoes'),form=walk(root,e=>e.tagName==='FORM');assert(form);
 let due=walk(form,e=>e.tagName==='INPUT'&&e.type==='date');due.value='2026-12-31';await form.listeners.submit({preventDefault(){}});await wait();
 assert([...stored.values()].some(v=>v.includes('Revisar escopo')), 'action persisted locally');
 assert.equal(errors.length,0,JSON.stringify(errors));console.log('PASS: synthetic authorized fixture renders all six screens; cockpit action link prefills and saves local action.');})();
