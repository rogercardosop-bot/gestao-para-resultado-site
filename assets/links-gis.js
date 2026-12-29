/* Link direto para o projeto no GIS (Salesforce LG) em todo nome de projeto do painel.
   Endereço: https://lg.lightning.force.com/lightning/r/pnr_project__c/<Id>/view, com o Id que vem na carga diária.
   Abre em nova aba; clicar no link não abre/fecha o detalhe da linha nem do cartão. */
(function () {
  'use strict';
  var BASE = 'https://lg.lightning.force.com/lightning/r/pnr_project__c/';
  var mapa = null, tamanho = -1;
  var norm = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };

  function idDe(nome) {
    var app = window.GP_app; if (!app || !app.projetos) return null;
    if (!mapa || tamanho !== app.projetos.length) {
      mapa = {}; tamanho = app.projetos.length;
      app.projetos.forEach(function (p) { if (p.id && /^[a-zA-Z0-9]{15,18}$/.test(p.id)) mapa[norm(p.projeto)] = p.id; });
    }
    return mapa[norm(nome)] || null;
  }
  window.GP_linkGIS = function (nome) { var id = idDe(nome); return id ? BASE + id + '/view' : null; };

  var css = '.gis-link{color:inherit;text-decoration:none;border-bottom:1px dashed rgba(34,83,204,.45)}' +
    '.gis-link:hover{color:var(--azul,#2253cc);border-bottom-style:solid}' +
    '.gis-link::after{content:"\\2197";font-size:.78em;margin-left:3px;color:var(--azul,#2253cc);opacity:.55}' +
    '.gis-link:hover::after{opacity:1}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function ligar(el) {
    if (!el || el.dataset.gis || el.querySelector('a')) return;
    var nome = norm(el.textContent); if (!nome) return;
    var url = window.GP_linkGIS(nome); el.dataset.gis = url ? '1' : '0'; if (!url) return;
    var a = document.createElement('a'); a.className = 'gis-link'; a.href = url; a.target = '_blank'; a.rel = 'noopener';
    a.title = 'Abrir o projeto no GIS (Salesforce)'; a.textContent = el.textContent;
    a.addEventListener('click', function (e) { e.stopPropagation(); });
    a.addEventListener('keydown', function (e) { e.stopPropagation(); });
    el.replaceChildren(a);
  }
  function varrer() {
    if (!window.GP_app || !window.GP_app.projetos) return;
    // nome do projeto com o cliente embaixo (Fila, janela de alerta, agenda do Conecta) e nos cartões
    document.querySelectorAll('td.gp-proj > div:first-child, .fc-nome').forEach(ligar);
    // primeira coluna de tabelas cujo cabeçalho é "Projeto"
    document.querySelectorAll('table.gp-table').forEach(function (t) {
      if (!t.tHead || !t.tHead.rows.length) return;
      var ths = Array.prototype.slice.call(t.tHead.rows[0].cells), idx = -1;
      ths.forEach(function (th, i) { var c = th.cloneNode(true); c.querySelectorAll('.gpi,.gpi-seta').forEach(function (x) { x.remove(); }); if (idx < 0 && norm(c.textContent) === 'Projeto') idx = i; });
      if (idx < 0) return;
      Array.prototype.forEach.call(t.tBodies, function (tb) {
        Array.prototype.forEach.call(tb.rows, function (tr) {
          if (tr.classList.contains('gp-detail')) return;
          var td = tr.cells[idx]; if (!td) return;
          if (td.children.length === 0) {
            if (td.dataset.gis) return;
            var span = document.createElement('span'); span.textContent = td.textContent; td.replaceChildren(span); td.dataset.gis = '1'; ligar(span);
          }
        });
      });
    });
  }
  var pend = null;
  function iniciar() {
    varrer();
    new MutationObserver(function () { clearTimeout(pend); pend = setTimeout(varrer, 60); }).observe(document.body, { childList: true, subtree: true });
  }
  document.addEventListener('gp:pronto', varrer);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
