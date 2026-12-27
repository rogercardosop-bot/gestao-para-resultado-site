/* Botão de Excel em todas as tabelas do painel (inclusive as que abrem por cima, como a lista de um alerta).
   Exporta o que está na tela agora: com os filtros e a ordem aplicados.
   Planilha 1 "Tela": as colunas como aparecem (números e % como número; valores abreviados em R$ mi/mil ficam como texto).
   Planilha 2 "Dados completos" (quando a tabela é de projetos): todos os campos do Salesforce desses projetos, sem arredondar.
   Planilha 3 "Filtros": data-base, filtros e quem exportou. */
(function () {
  'use strict';
  var css = [
    '.gpx{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px 0 6px;border-radius:8px;border:1px solid #CFE3D6;background:#F3FAF5;',
    'color:#1D6F42;font:700 12px/1 Carlito,Calibri,system-ui,sans-serif;cursor:pointer;white-space:nowrap}',
    '.gpx:hover{background:#E2F3E8;border-color:#1D6F42}.gpx:disabled{opacity:.6;cursor:progress}',
    '.gpx svg{width:18px;height:18px;flex:none}',
    '.gpx-card{position:relative}.gpx-card > .gpx{position:absolute;top:16px;right:16px;z-index:2}',
    '.gpx-card > h3{padding-right:150px}',
    '.gpx-bar{display:flex;justify-content:flex-end;margin:0 0 8px}'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var ICONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="2" width="18" height="20" rx="3" fill="#1D6F42"/>' +
    '<path d="M8 7.5l3 4.5-3 4.5M16 7.5l-3 4.5 3 4.5" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function carregarXLSX() {
    return new Promise(function (ok, falha) {
      if (window.XLSX) return ok();
      var s = document.createElement('script'); s.src = 'assets/xlsx.full.min.js'; s.onload = ok; s.onerror = falha; document.head.appendChild(s);
    });
  }
  var norm = function (s) { return String(s || '').replace(/[↕▲▼]/g, '').replace(/\s+/g, ' ').trim(); };
  function textoTh(th) { var c = th.cloneNode(true); c.querySelectorAll('.gpi,.gpi-seta').forEach(function (x) { x.remove(); }); return norm(c.textContent); }
  function textoTd(td) {
    var M = '\u0001', c = td.cloneNode(true);
    c.querySelectorAll('.gp-tag').forEach(function (g) { g.textContent = M + norm(g.textContent) + M; });
    c.querySelectorAll('br,div').forEach(function (g) { g.insertAdjacentText('beforebegin', M); });
    var partes = (c.textContent || '').split(M).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    return partes.join(' · ');
  }
  var EPOCA = Date.UTC(1899, 11, 30);
  function serial(y, m, d) { return (Date.UTC(y, m - 1, d) - EPOCA) / 86400000; }

  // texto da tela → valor da planilha
  function celula(t) {
    var s = t.replace(/−/g, '-');
    if (!s || /^[—·…-]$/.test(s)) return { v: '' };
    var d = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (d) return { v: serial(+d[3], +d[2], +d[1]), t: 'n', z: 'dd/mm/yyyy' };
    var p = s.match(/^(-?\d{1,3}(?:\.\d{3})*(?:,\d+)?|-?\d+(?:,\d+)?)\s*%$/);
    if (p) return { v: parseFloat(p[1].replace(/\./g, '').replace(',', '.')) / 100, t: 'n', z: '0.0%' };
    var h = s.match(/^(-?\d{1,3}(?:\.\d{3})*(?:,\d+)?|-?\d+(?:,\d+)?)\s*h$/);
    if (h) return { v: parseFloat(h[1].replace(/\./g, '').replace(',', '.')), t: 'n', z: '#,##0' };
    var n = s.match(/^-?\d{1,3}(?:\.\d{3})*(?:,\d+)?$|^-?\d+(?:,\d+)?$/);
    if (n) { var v = parseFloat(s.replace(/\./g, '').replace(',', '.')); return { v: v, t: 'n', z: /,/.test(s) ? '#,##0.0' : '#,##0' }; }
    var r = s.match(/^R\$\s*(-?\d{1,3}(?:\.\d{3})*(?:,\d+)?|-?\d+)$/);   // R$ inteiro, sem abreviar
    if (r) return { v: parseFloat(r[1].replace(/\./g, '').replace(',', '.')), t: 'n', z: '"R$" #,##0' };
    return { v: t };
  }

  function nomeArquivo(t) {
    return String(t).normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
  }
  function hojeISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function brData(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || '—'); }

  function tituloDe(t) {
    var dlg = t.closest('dialog'); if (dlg) { var tt = dlg.querySelector('.gp-dlg-tit'); return 'Alerta ' + norm(tt ? tt.textContent : ''); }
    var card = t.closest('.gp-card'); var h = card && card.querySelector(':scope > h3');
    var tx = ''; if (h) { var c = h.cloneNode(true); c.querySelectorAll('.gpi,.gpx').forEach(function (x) { x.remove(); }); tx = norm(c.textContent).replace(/\s*×\s*/g, ' x '); }
    return tx || t.getAttribute('aria-label') || 'Tabela';
  }
  function descricaoFiltros(t) {
    var linhas = [];
    var app = window.GP_app || {};
    linhas.push(['Painel', 'Gestão para Resultado · Carteira EP 2.2']);
    linhas.push(['Tabela', tituloDe(t)]);
    linhas.push(['Data-base da carteira', brData(app.dataBase)]);
    var p = (window.dash && dash.params) ? dash.params() : {};
    linhas.push(['GP', p.gp || 'Todos']);
    linhas.push(['Fase', p.fase || 'Todas']);
    if (p.faixa) linhas.push(['Faixa de consumo', p.faixa]);
    if (t.closest('#fila')) {
      var b = document.getElementById('busca'); if (b && b.value) linhas.push(['Busca', b.value]);
      var so = document.getElementById('so_alerta'); if (so) linhas.push(['Só com alerta', so.checked ? 'Sim' : 'Não']);
      var fn = document.querySelector('[data-draw=fila_n]'); if (fn) linhas.push(['Na tela', norm(fn.textContent).replace(/limpar ×$/, '').trim()]);
    }
    var dlg = t.closest('dialog'); if (dlg) { var sub = dlg.querySelector('.gp-dlg-sub'); if (sub) linhas.push(['Regra', norm(sub.textContent)]); }
    if (t._gpiSort) linhas.push(['Ordem', t._gpiSort.texto + (t._gpiSort.dir > 0 ? ' (crescente)' : ' (decrescente)')]);
    var perfil = app.perfil || {}; linhas.push(['Exportado por', (perfil.nome || '') + (perfil.email ? ' (' + perfil.email + ')' : '')]);
    linhas.push(['Exportado em', new Date().toLocaleString('pt-BR')]);
    linhas.push(['Observação', 'A planilha “Tela” traz os valores como aparecem no painel (valores em R$ mil/mi ficam como texto). A planilha “Dados completos”, quando existe, traz os campos do Salesforce sem arredondar.']);
    return linhas;
  }

  function linhasVisiveis(t) {
    var out = [];
    Array.prototype.forEach.call(t.tBodies, function (tb) {
      Array.prototype.forEach.call(tb.rows, function (tr) {
        if (tr.hidden || tr.classList.contains('gp-detail') || tr.style.display === 'none') return;
        if (tr.cells.length === 1 && tr.cells[0].colSpan > 1) return;     // linha de mensagem
        out.push(tr);
      });
    });
    return out;
  }

  async function exportar(t, btn) {
    btn.disabled = true; var txt = btn.querySelector('span'); var antes = txt.textContent; txt.textContent = 'Gerando…';
    try {
      await carregarXLSX();
      var X = window.XLSX, wb = X.utils.book_new();
      var ths = t.tHead ? Array.prototype.slice.call(t.tHead.rows[0].cells) : [];
      var cols = ths.map(function (th, i) { return { i: i, nome: textoTh(th) }; }).filter(function (c) { return c.nome && c.nome !== 'Ações'; });
      var trs = linhasVisiveis(t);
      // coluna de projeto com o cliente embaixo vira duas colunas
      var expandida = [];
      cols.forEach(function (c) {
        var temCli = trs.some(function (tr) { var td = tr.cells[c.i]; return td && td.classList.contains('gp-proj') && td.children.length > 1; });
        expandida.push({ i: c.i, nome: c.nome, parte: temCli ? 0 : null });
        if (temCli) expandida.push({ i: c.i, nome: 'Cliente', parte: 1 });
      });
      cols = expandida;
      var valorDe = function (tr, c) { var td = tr.cells[c.i]; if (!td) return ''; if (c.parte !== null) { var el = td.children[c.parte]; return el ? norm(el.textContent) : ''; } return textoTd(td); };
      // planilha Tela
      var aoa = [cols.map(function (c) { return c.nome; })];
      trs.forEach(function (tr) { aoa.push(cols.map(function (c) { return valorDe(tr, c); })); });
      var ws = X.utils.aoa_to_sheet(aoa);
      for (var r = 1; r < aoa.length; r++) for (var c = 0; c < cols.length; c++) {
        var ref = X.utils.encode_cell({ r: r, c: c }), v = celula(aoa[r][c]);
        if (v.t) ws[ref] = { t: v.t, v: v.v, z: v.z }; else ws[ref] = { t: 's', v: String(v.v) };
      }
      ws['!cols'] = cols.map(function (c, k) { var w = Math.max(c.nome.length, ...aoa.slice(1, 200).map(function (l) { return String(l[k] || '').length; })); return { wch: Math.min(60, Math.max(8, w + 2)) }; });
      ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, aoa.length - 1), c: Math.max(0, cols.length - 1) } }) };
      ws['!freeze'] = { xSplit: 0, ySplit: 1 }; ws['!views'] = [{ state: 'frozen', ySplit: 1 }];
      X.utils.book_append_sheet(wb, ws, 'Tela');
      // planilha Dados completos (linhas de projeto)
      var app = window.GP_app || {}, base = app.projetos || [];
      var chaves = trs.map(function (tr) { var k = tr.getAttribute('data-key'); try { return k ? decodeURIComponent(k) : null; } catch (e) { return k; } });
      var porNome = {}; base.forEach(function (p) { porNome[p.projeto] = p; });
      var achados = chaves.map(function (k) { return k ? porNome[k] : null; }).filter(Boolean);
      if (achados.length) {
        var campos = []; achados.forEach(function (p) { Object.keys(p).forEach(function (k) { if (campos.indexOf(k) < 0) campos.push(k); }); });
        campos.sort(function (a, b) { return (a === 'projeto' ? -2 : a === 'gp' ? -1 : 0) - (b === 'projeto' ? -2 : b === 'gp' ? -1 : 0); });
        var aloc = window.GP_aloc || null;
        var cab = campos.slice(); if (aloc) cab.push('conecta_horas_futuras', 'conecta_horas_periodo', 'conecta_consultores', 'conecta_situacao');
        var linhas = achados.map(function (p) {
          var l = campos.map(function (k) { var v = p[k]; if (v === null || v === undefined) return ''; if (typeof v === 'object') return JSON.stringify(v); var dd = typeof v === 'string' && v.match(/^(\d{4})-(\d{2})-(\d{2})$/); return dd ? { t: 'n', v: serial(+dd[1], +dd[2], +dd[3]), z: 'dd/mm/yyyy' } : v; });
          if (aloc) { var a = aloc[p.projeto]; l.push(a ? a.horas_futuras : '', a ? a.horas_agenda : '', a ? a.consultores : '', a ? a.situacao : ''); }
          return l;
        });
        var ws2 = X.utils.aoa_to_sheet([cab].concat(linhas));
        ws2['!cols'] = cab.map(function (k) { return { wch: k === 'resumo_acompanhamento' ? 80 : Math.min(40, Math.max(10, k.length + 2)) }; });
        ws2['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: linhas.length, c: cab.length - 1 } }) };
        X.utils.book_append_sheet(wb, ws2, 'Dados completos');
      }
      var ws3 = X.utils.aoa_to_sheet(descricaoFiltros(t)); ws3['!cols'] = [{ wch: 24 }, { wch: 110 }];
      X.utils.book_append_sheet(wb, ws3, 'Filtros');
      var app2 = window.GP_app || {};
      X.writeFile(wb, nomeArquivo(tituloDe(t) + ' - EP 2.2 - ' + (app2.dataBase || hojeISO())) + '.xlsx', { compression: true });
      try { if (app2.sb && app2.perfil) app2.sb.rpc('registrar_acesso', { p_evento: 'exportacao', p_detalhe: tituloDe(t) + ' · ' + trs.length + ' linhas' }).then(function () {}, function () {}); } catch (e) { /* registro é opcional */ }
      txt.textContent = trs.length + ' linhas ✓'; setTimeout(function () { txt.textContent = antes; }, 2200);
    } catch (e) {
      console.error(e); txt.textContent = 'Falhou'; setTimeout(function () { txt.textContent = antes; }, 2500);
    } finally { btn.disabled = false; }
  }

  function botao(t) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'gpx';
    b.title = 'Exportar para Excel o que está na tela, com os filtros e a ordem atuais';
    b.setAttribute('aria-label', 'Exportar para Excel: ' + tituloDe(t));
    b.innerHTML = ICONE + '<span>Exportar</span>';
    b.addEventListener('click', function (e) { e.stopPropagation(); exportar(t, b); });
    return b;
  }
  function decorar(t) {
    if (t.dataset.gpx) return; t.dataset.gpx = '1';
    var dlg = t.closest('dialog');
    if (dlg) { var head = dlg.querySelector('.gp-dlg-head'); var x = head && head.querySelector('.gp-dlg-x'); if (head) { var w = document.createElement('div'); w.style.cssText = 'display:flex;gap:10px;align-items:flex-start'; w.appendChild(botao(t)); if (x) w.appendChild(x); head.appendChild(w); } return; }
    var card = t.closest('.gp-card'), h3 = card && card.querySelector(':scope > h3');
    var tabelas = card ? card.querySelectorAll('table.gp-table') : [];
    if (card && h3 && tabelas.length === 1) { card.classList.add('gpx-card'); card.appendChild(botao(t)); return; }
    var bar = document.createElement('div'); bar.className = 'gpx-bar'; bar.appendChild(botao(t));
    var alvo = t.closest('.gp-tablewrap, .gp-table-wrap, .gp-scroll') || t; alvo.parentNode.insertBefore(bar, alvo);
  }
  function varrer() { document.querySelectorAll('table.gp-table').forEach(decorar); }
  var pend = null;
  function iniciar() {
    varrer();
    new MutationObserver(function () { clearTimeout(pend); pend = setTimeout(varrer, 80); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
