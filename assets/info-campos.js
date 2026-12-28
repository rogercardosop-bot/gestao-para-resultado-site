/* Em todo o painel:
   1) Ordenação: clicar no cabeçalho de qualquer coluna ordena a tabela (de novo inverte).
      Mantém a linha de detalhe junto da linha do projeto e a linha Total no fim.
      A ordem escolhida continua valendo quando o painel redesenha a tabela.
   2) "i" amarelo: sempre visível nos campos documentados (cabeçalho, indicador ou quadro);
      clicar abre a explicação: o que mostra, de onde vem, o que tem e o cálculo. Textos em assets/glossario.js. */
(function () {
  'use strict';

  // ---------- estilo ----------
  var css = [
    '.gpi-host{position:relative}',
    '.gpi{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-left:5px;border-radius:50%;',
    'background:#FFF4B8;border:1px solid #E6C64C;color:#7A5B00;font:italic 700 11px/1 Georgia,serif;cursor:pointer;vertical-align:middle;',
    'opacity:1;transition:background .12s;padding:0;flex:none}',
    '.gpi-host:hover .gpi,.gpi:focus-visible,.gpi.aberto{opacity:1}',
    '.gpi:focus-visible{outline:2px solid var(--mi-accent,#2253cc);outline-offset:2px}',
    '@media (hover:none){.gpi{opacity:1}}',
    '.gpi:hover{background:#FFE97A}',
    'th.gpi-sort{cursor:pointer;user-select:none;white-space:nowrap}',
    'th.gpi-sort:hover{color:var(--color-fg,#111)}',
    'th .gpi-seta{display:inline-block;width:10px;margin-left:3px;font-size:10px;color:var(--color-fg-muted,#888);opacity:.35}',
    'th.gpi-sort:hover .gpi-seta{opacity:.8}',
    'th[aria-sort=ascending] .gpi-seta,th[aria-sort=descending] .gpi-seta{opacity:1;color:var(--azul,#1f4fd1)}',
    '.gpi-pop{position:fixed;box-sizing:border-box;z-index:9999;width:min(380px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;background:var(--mi-panel,#FFFDF0);border:1px solid var(--linha,#E6C64C);border-radius:10px;',
    'box-shadow:0 8px 28px rgba(0,0,0,.18);padding:12px 14px 10px;font:400 13px/1.45 Carlito,Calibri,system-ui,sans-serif;color:var(--tinta,#2b2b2b);text-transform:none;letter-spacing:0;text-align:left;white-space:normal}',
    '.gpi-pop h4{margin:0 22px 6px 0;font:700 14px/1.3 Carlito,Calibri,system-ui,sans-serif;color:var(--tinta,#5c4500)}',
    '.gpi-pop dl{margin:0}.gpi-pop dt{font-weight:700;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--tinta-mudo,#8a6d00);margin-top:7px}',
    '.gpi-pop dd{margin:2px 0 0}.gpi-pop dd.calc{font-size:12.5px;background:var(--mi-accent-soft,#FFF4C4);color:var(--tinta,#2b2b2b);border-radius:6px;padding:6px 8px}',
    '.gpi-pop .gpi-x{position:absolute;top:6px;right:8px;border:0;background:none;font-size:18px;line-height:1;color:var(--tinta-mudo,#8a6d00);cursor:pointer}'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var norm = function (s) { return String(s || '').replace(/\s+/g, ' ').replace(/[▲▼]/g, '').trim(); };
  var MES = /^(Jan|Fev|Mar|Abr|Mai|Jun|Jul|Ago|Set|Out|Nov|Dez)\/\d{2}$/i;
  function nomeTabela(t) { return t.getAttribute('aria-label') || ''; }
  function textoTh(th) { var c = th.cloneNode(true); c.querySelectorAll('.gpi,.gpi-seta').forEach(function (x) { x.remove(); }); return norm(c.textContent); }
  function gloss(k) { return (window.GP_GLOSS || {})[k] || null; }

  // ---------- popover ----------
  var pop = null, popDe = null;
  function fechar() { if (pop) { pop.remove(); pop = null; } if (popDe) { popDe.classList.remove('aberto'); popDe.setAttribute('aria-expanded','false'); popDe = null; } }
  function abrir(btn, g) {
    var mesmo = popDe === btn; fechar(); if (mesmo) return;
    pop = document.createElement('div'); pop.className = 'gpi-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', g.t); pop.setAttribute('tabindex','-1');
    var h = document.createElement('h4'); h.textContent = g.t; pop.appendChild(h);
    var x = document.createElement('button'); x.className = 'gpi-x'; x.type = 'button'; x.setAttribute('aria-label', 'Fechar'); x.textContent = '×'; x.onclick = function(){ fechar(); if(btn.isConnected) btn.focus(); }; pop.appendChild(x);
    var dl = document.createElement('dl');
    [['O que mostra', g.o], ['De onde vem', g.f], ['O que tem', g.c], ['Cálculo', g.x]].forEach(function (p) {
      if (!p[1]) return;
      var dt = document.createElement('dt'); dt.textContent = p[0]; var dd = document.createElement('dd'); dd.textContent = p[1];
      if (p[0] === 'Cálculo') dd.className = 'calc';
      dl.appendChild(dt); dl.appendChild(dd);
    });
    pop.appendChild(dl); var dialog = btn.closest('dialog[open]'); (dialog || document.body).appendChild(pop);
    var r = btn.getBoundingClientRect(), w = pop.offsetWidth, hh = pop.offsetHeight;
    var left = Math.max(8, Math.min(r.left - 12, document.documentElement.clientWidth - w - 8));
    var top = r.bottom + 6; if (top + hh > window.innerHeight - 8) top = Math.max(8, r.top - hh - 6);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    popDe = btn; btn.classList.add('aberto'); btn.setAttribute('aria-expanded','true'); pop.focus({preventScroll:true});
  }
  document.addEventListener('click', function (e) { if (pop && !pop.contains(e.target) && !e.target.closest('.gpi')) fechar(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop) { e.preventDefault(); e.stopPropagation(); var btn=popDe; fechar(); if(btn && btn.isConnected) btn.focus(); } }, true);
  document.addEventListener('close',function(e){if(pop && e.target.contains(pop)) fechar();},true);
  window.addEventListener('scroll',fechar,{passive:true});
  window.addEventListener('resize', fechar);

  function botaoInfo(g) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'gpi'; b.textContent = 'i';
    b.setAttribute('aria-label', 'O que é: ' + g.t); b.setAttribute('aria-expanded','false'); b.title='Informações: '+g.t;
    b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); abrir(b, g); });
    return b;
  }

  // ---------- ordenação ----------
  function valor(td) {
    if (!td) return { v: null };
    var s = norm(td.innerText || td.textContent).replace(/−/g, '-');
    if (!s || /^[—·-]$/.test(s) || s === '…' || /^(nunca|sem saldo|não informado)$/i.test(s)) return { v: null };
    var d = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ ,]+(\d{2}):(\d{2}))?/);
    if (d) return { v: Date.UTC(+d[3], +d[2] - 1, +d[1], +(d[4] || 0), +(d[5] || 0)), tipo: 'n' };
    var m = s.match(/^(?:R\$\s*)?(>\s*)?(-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?)\s*(mi|mil|bi)?/i);
    if (m) {
      var n = parseFloat(m[2].replace(/\./g, '').replace(',', '.'));
      var u = (m[3] || '').toLowerCase(); if (u === 'mil') n *= 1e3; else if (u === 'mi') n *= 1e6; else if (u === 'bi') n *= 1e9;
      return { v: n, tipo: 'n' };
    }
    return { v: s.toLocaleLowerCase('pt-BR'), tipo: 't' };
  }
  var ocupado = false, obs = null;
  function grupos(tb) {
    var gs = [], fim = [];
    Array.prototype.forEach.call(tb.children, function (tr) {
      if (tr.classList.contains('gp-total')) { fim.push(tr); return; }
      if (tr.classList.contains('gp-detail') && gs.length) { gs[gs.length - 1].push(tr); return; }
      gs.push([tr]);
    });
    return { gs: gs, fim: fim };
  }
  function linhaMensagem(tr) { return tr.children.length === 1 && tr.children[0].colSpan > 1; }
  function aplicar(t) { ocupado = true; try { aplicar0(t); } finally { obs.takeRecords(); ocupado = false; } }
  function aplicar0(t) {
    var s = t._gpiSort; if (!s) return;
    var ths = t.tHead ? Array.prototype.slice.call(t.tHead.rows[0].cells) : [];
    var idx = -1; ths.forEach(function (th, i) { if (textoTh(th) === s.texto) idx = i; });
    ths.forEach(function (th, i) { if (th.classList.contains('gpi-sort')) th.setAttribute('aria-sort', i === idx ? (s.dir > 0 ? 'ascending' : 'descending') : 'none'); var a = th.querySelector('.gpi-seta'); if (a) a.textContent = i === idx ? (s.dir > 0 ? '▲' : '▼') : '↕'; });
    if (idx < 0) return;
    Array.prototype.forEach.call(t.tBodies, function (tb) {
      var g = grupos(tb); if (g.gs.length < 2 || g.gs.some(function (x) { return linhaMensagem(x[0]); })) return;
      var vals = g.gs.map(function (x, k) { return { x: x, k: k, val: valor(x[0].children[idx]) }; });
      var nums = vals.filter(function (a) { return a.val.tipo === 'n'; }).length, txts = vals.filter(function (a) { return a.val.tipo === 't'; }).length;
      var numerico = nums >= txts;
      vals.sort(function (a, b) {
        var va = a.val.v, vb = b.val.v;
        var ia = va === null || (numerico ? a.val.tipo !== 'n' : false), ib = vb === null || (numerico ? b.val.tipo !== 'n' : false);
        if (ia && ib) return a.k - b.k; if (ia) return 1; if (ib) return -1;   // vazios sempre no fim
        var c = numerico ? va - vb : String(va).localeCompare(String(vb), 'pt-BR', { numeric: true });
        return c * s.dir || a.k - b.k;
      });
      vals.forEach(function (a) { a.x.forEach(function (tr) { tb.appendChild(tr); }); });
      g.fim.forEach(function (tr) { tb.appendChild(tr); });
    });
  }
  function clicarCabecalho(t, th) {
    var txt = textoTh(th), s = t._gpiSort;
    if (s && s.texto === txt) s.dir = -s.dir;
    else { var v = Array.prototype.slice.call(t.tBodies[0] ? t.tBodies[0].rows : []).slice(0, 8).map(function (tr) { return valor(tr.children[th.cellIndex]); });
      var num = v.filter(function (x) { return x.tipo === 'n'; }).length >= v.filter(function (x) { return x.tipo === 't'; }).length;
      s = t._gpiSort = { texto: txt, dir: num ? -1 : 1 }; }   // números: maior primeiro; texto: A→Z
    aplicar(t);
  }

  // ---------- decorar ----------
  function decorarTabela(t) {
    if (!t.tHead || !t.tHead.rows.length) return;
    var nome = nomeTabela(t);
    Array.prototype.forEach.call(t.tHead.rows[0].cells, function (th) {
      if (th.dataset.gpi) return; th.dataset.gpi = '1';
      var txt = textoTh(th); if (!txt) return;
      th.classList.add('gpi-sort', 'gpi-host'); th.setAttribute('aria-sort', 'none'); th.title = th.title || 'Clique para ordenar';
      var seta = document.createElement('span'); seta.className = 'gpi-seta'; seta.textContent = '↕'; seta.setAttribute('aria-hidden', 'true');
      var g = gloss(nome + '|' + txt) || (MES.test(txt) ? gloss(nome + '|#mes') : null) || gloss('col:' + txt);
      if (g) th.appendChild(botaoInfo(g));
      th.appendChild(seta);
      th.addEventListener('click', function (e) { if (e.target.closest('.gpi')) return; clicarCabecalho(t, th); });
    });
    if (t._gpiSort) aplicar0(t);
  }
  function decorarIndicador(k) {
    if (k.dataset.gpi) return; k.dataset.gpi = '1';
    var g = gloss('k:' + norm(k.textContent)); if (!g) return;
    var tile = k.closest('.gp-tile') || k.parentNode; tile.classList.add('gpi-host');
    k.appendChild(botaoInfo(g));
  }
  function decorarQuadro(h) {
    if (h.dataset.gpi) return; h.dataset.gpi = '1';
    var g = gloss('c:' + norm(h.textContent)) || gloss('mcard:' + norm(h.textContent)); if (!g) return;
    h.classList.add('gpi-host'); h.appendChild(botaoInfo(g));
  }

  // Indicadores das novas áreas, títulos de gráficos, ficha 360°, conciliação
  // e colunas dos novos quadros. Sem botões dentro de outros botões/labels.
  function decorarNovo(el, prefixos) {
    if (el.dataset.gpi || el.closest('button, label')) return;
    var txt = textoTh(el), g = null;
    for (var i=0;i<prefixos.length&&!g;i++) g=gloss(prefixos[i]+txt);
    if (!g && el.matches('th') && /^\d{2}\/\d{4}$/.test(txt)) g=gloss('col:#mes');
    if (!g) return;
    el.dataset.gpi='1'; el.classList.add('gpi-host'); el.appendChild(botaoInfo(g));
  }
  function varrer(raiz) { ocupado = true; try { varrer0(raiz); } finally { if (obs) obs.takeRecords(); ocupado = false; } }
  function varrer0(raiz) {
    (raiz || document).querySelectorAll('table.gp-table').forEach(decorarTabela);
    (raiz || document).querySelectorAll('.gp-tile .gp-k').forEach(decorarIndicador);
    (raiz || document).querySelectorAll('.gp-card > h3').forEach(decorarQuadro);
    (raiz || document).querySelectorAll('.mi-metric-label,.mi-score-info > strong,.mi-dimension .mi-row > span').forEach(function(e){decorarNovo(e,['m:','k:']);});
    (raiz || document).querySelectorAll('.mi-cardhead > h2,.mi-card > h2,.mi-card > h3,.v4-insight h3,.v4-detail-card > h3,.v4-search-results > h3').forEach(function(e){decorarNovo(e,['mcard:','c:']);});
    (raiz || document).querySelectorAll('.v4-field > span:first-child').forEach(function(e){decorarNovo(e,['p:','m:','col:']);});
    (raiz || document).querySelectorAll('.mi-table thead th,.v4-table thead th').forEach(function(e){decorarNovo(e,['col:','p:','m:']);});
    (raiz || document).querySelectorAll('.rec-label').forEach(function(e){decorarNovo(e,['k:']);});
  }

  // tabelas redesenhadas pelo painel: reaplica a ordem escolhida; cabeçalhos recriados ganham ordenação e "i"
  var pend = null, sujas = new Set();
  obs = new MutationObserver(function (muts) {
    if (ocupado) return;
    if(popDe && !popDe.isConnected) fechar();
    muts.forEach(function (m) { var t = m.target.closest && m.target.closest('table.gp-table'); if (t) sujas.add(t); });
    clearTimeout(pend);
    pend = setTimeout(function () {
      varrer(document);
      sujas.forEach(function (t) { if (t._gpiSort) aplicar(t); }); sujas.clear();
    }, 30);
  });
  function iniciar() {
    varrer(document);
    obs.observe(document.body, { childList: true, subtree: true });
    // o seletor "Ordenar por" da Fila devolve a ordem ao seletor
    var o = document.getElementById('ordem');
    if (o) o.addEventListener('change', function () { var t = o.closest('section').querySelector('table.gp-table'); if (t) { t._gpiSort = null; aplicar(t); t.tHead.querySelectorAll('th').forEach(function (th) { th.setAttribute('aria-sort', 'none'); var a = th.querySelector('.gpi-seta'); if (a) a.textContent = '↕'; }); } }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
