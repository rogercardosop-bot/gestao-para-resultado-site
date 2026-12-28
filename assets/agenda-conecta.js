/* Agenda por projeto vinda do LG Conecta (tela Projetos, agenda dia a dia de cada consultor), cruzada com a carteira:
   GP responsável, fase, término e saldo faturável do Salesforce. Mostra no topo da seção Agenda dos consultores:
   indicadores, tabela por GP e tabela por projeto com os meses à frente. Lê window.GP_aloc (assets/alocacao.js). */
(function () {
  'use strict';
  var ATIVAS = ['Em planejamento', 'Em andamento', 'Homologação', 'Em encerramento'];
  var MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var fInt = function (v) { return Math.round(v || 0).toLocaleString('pt-BR'); };
  var fH = function (v) { return v === null || v === undefined ? '—' : fInt(v) + ' h'; };
  var rotMes = function (m) { return m ? MESES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4) : '—'; };
  var fData = function (s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : '—'; };
  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  var SEV = { 'Agenda futura sem saldo': 'bad', 'Agenda futura acima do saldo': 'warn', 'Sem agenda futura com saldo': 'warn', 'Sem projeto no Conecta': 'info' };
  var SEV_AL = function (a) { return /depois do término/.test(a) ? 'warn' : /acaba antes/.test(a) ? 'warn' : 'info'; };

  function el(tag, cls, txt) { var x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined && txt !== null) x.textContent = txt; return x; }
  function tagEl(t, sev) { return el('span', 'gp-tag ' + (sev || 'info'), t); }
  function td(tr, v, cls) { var c = el('td', cls || ''); if (v instanceof Node) c.appendChild(v); else c.textContent = v; tr.appendChild(c); return c; }

  function mesesAFrente(ref, n) {
    var y = +ref.slice(0, 4), m = +ref.slice(5, 7), out = [];
    for (var i = 0; i < n; i++) { out.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12) { m = 1; y++; } }
    return out;
  }

  // projetos ativos da carteira atual (respeita filtros de GP e fase do painel), com a agenda do Conecta
  function linhas() {
    var app = window.GP_app || {}, A = window.GP_aloc || {};
    var p = (window.dash && dash.params) ? dash.params() : {};
    return (app.projetos || []).filter(function (r) {
      if (ATIVAS.indexOf(r.fase) < 0) return false;
      if (p.gp && r.gp !== p.gp) return false;
      if (p.fase && r.fase !== p.fase) return false;
      return true;
    }).map(function (r) {
      var a = A[r.projeto] || null;
      var saldo = +r.saldo_horas_fat || 0;
      var fut = a ? +a.horas_futuras || 0 : 0;
      var sit;
      if (!a || !(a.projetos_conecta || []).length) sit = 'Sem projeto no Conecta';
      else if (fut === 0) sit = saldo > 8 ? 'Sem agenda futura com saldo' : 'OK';
      else if (saldo <= 0) sit = 'Agenda futura sem saldo';
      else if (fut > saldo * 1.1 && fut - saldo > 8) sit = 'Agenda futura acima do saldo';
      else sit = 'OK';
      return { r: r, a: a, saldo: saldo, fut: fut, sit: sit, alertas: a ? (a.alertas_agenda || []) : [] };
    });
  }

  function desenhar(raiz) {
    raiz.replaceChildren();
    var A = window.GP_aloc;
    if (!A) { raiz.appendChild(el('p', 'gp-muted', 'Carregando a agenda do LG Conecta…')); return; }
    var ref = window.GP_alocRef;
    if (!ref || !Object.keys(A).length) {
      var c0 = el('div', 'gp-card'); c0.appendChild(el('h3', '', 'Agenda por projeto (LG Conecta)'));
      c0.appendChild(el('p', 'gp-sub', 'Ainda não carregada. O administrador carrega o arquivo de alocação do LG Conecta em Gestão de acessos → Carga do dia.'));
      raiz.appendChild(c0); return;
    }
    var L = linhas();
    var meses = mesesAFrente(ref, 6);
    var comAg = L.filter(function (x) { return x.fut > 0; });
    var tot = L.reduce(function (s, x) { return s + x.fut; }, 0);
    var semAg = L.filter(function (x) { return x.sit === 'Sem agenda futura com saldo'; });
    var acima = L.filter(function (x) { return x.sit === 'Agenda futura acima do saldo' || x.sit === 'Agenda futura sem saldo'; });
    var outros = L.filter(function (x) { return x.alertas.some(function (a) { return /outra pessoa/.test(a); }); });
    var termino = L.filter(function (x) { return x.alertas.some(function (a) { return /término/.test(a); }); });

    // cabeçalho do bloco
    var cab = el('div', 'agc-cab');
    cab.appendChild(el('h2', 'agc-tit', 'Agenda por projeto · LG Conecta'));
    cab.appendChild(el('p', 'gp-muted', 'Horas agendadas de cada consultor em cada projeto, dia a dia, lidas da tela Projetos do LG Conecta em ' + fData(ref) + ' e cruzadas com o GP, a fase, o término e o saldo faturável do Salesforce. “Daqui para frente” = a partir de ' + fData(ref) + '.'));
    raiz.appendChild(cab);

    // indicadores
    var tiles = el('div', 'gp-tiles');
    var tile = function (k, v, n, cls) { var t = el('div', 'gp-card gp-tile' + (cls ? ' ' + cls : '')); t.appendChild(el('div', 'gp-k', k)); t.appendChild(el('div', 'gp-v', v)); t.appendChild(el('div', 'gp-n', n)); tiles.appendChild(t); };
    tile('Agenda futura (Conecta)', fH(tot), comAg.length + ' de ' + L.length + ' projetos ativos com agenda');
    tile('Sem agenda futura com saldo', String(semAg.length), fInt(semAg.reduce(function (s, x) { return s + x.saldo; }, 0)) + ' h de saldo sem ninguém agendado', semAg.length ? 'is-warn' : '');
    tile('Agenda acima do saldo ou sem saldo', String(acima.length), fInt(acima.reduce(function (s, x) { return s + Math.max(0, x.fut - Math.max(0, x.saldo)); }, 0)) + ' h agendadas além do saldo', acima.length ? 'is-bad' : '');
    tile('Agenda fora do prazo', String(termino.length), 'agenda depois do término ou acabando antes dele', termino.length ? 'is-warn' : '');
    tile('Agenda pedida por outra pessoa', String(outros.length), 'projetos com mais da metade da agenda futura pedida por quem não é o GP');
    raiz.appendChild(tiles);

    // por GP
    var porGp = {};
    L.forEach(function (x) {
      var g = x.r.gp || '(sem GP)'; var o = porGp[g] || (porGp[g] = { ativos: 0, com: 0, sem: 0, fut: 0, saldo: 0, futGp: 0, meses: {}, alertas: 0 });
      o.ativos++; if (x.fut > 0) o.com++; if (x.sit === 'Sem agenda futura com saldo') o.sem++;
      o.fut += x.fut; o.saldo += x.saldo; o.futGp += x.a ? +x.a.pedido_pelo_gp_futuro || 0 : 0;
      if (x.sit !== 'OK' && x.sit !== 'Sem projeto no Conecta') o.alertas++; o.alertas += x.alertas.length;
      if (x.a && x.a.meses) meses.forEach(function (m) { o.meses[m] = (o.meses[m] || 0) + (+x.a.meses[m] || 0); });
    });
    var c1 = el('div', 'gp-card'); c1.appendChild(el('h3', '', 'Agenda do Conecta por GP'));
    c1.appendChild(el('p', 'gp-sub', 'Projetos ativos de cada GP com a agenda do Conecta: quanto está agendado daqui para frente, quanto isso cobre do saldo faturável e quanto o próprio GP pediu. Os meses somam todas as horas agendadas no mês.'));
    var w1 = el('div', 'gp-tablewrap'), t1 = el('table', 'gp-table'); t1.setAttribute('aria-label', 'Agenda do Conecta por GP');
    var h1 = el('tr'); ['GP', 'Ativos', 'Com agenda futura', 'Sem agenda com saldo', 'Agenda futura', 'Saldo faturável', 'Agenda ÷ saldo', 'Pedido pelo GP', 'Alertas de agenda'].concat(meses.map(rotMes)).forEach(function (t, i) { var th = el('th', i ? 'num' : '', t); h1.appendChild(th); });
    var th1 = el('thead'); th1.appendChild(h1); t1.appendChild(th1);
    var b1 = el('tbody'), T = { ativos: 0, com: 0, sem: 0, fut: 0, saldo: 0, futGp: 0, alertas: 0, meses: {} };
    Object.keys(porGp).sort(function (a, b) { return porGp[b].fut - porGp[a].fut; }).forEach(function (g) {
      var o = porGp[g]; var tr = el('tr'); tr.setAttribute('data-key', encodeURIComponent(g));
      ['ativos', 'com', 'sem', 'fut', 'saldo', 'futGp', 'alertas'].forEach(function (k) { T[k] += o[k]; }); meses.forEach(function (m) { T.meses[m] = (T.meses[m] || 0) + (o.meses[m] || 0); });
      linhaGp(tr, g, o, meses); b1.appendChild(tr);
    });
    var trT = el('tr', 'gp-total'); linhaGp(trT, 'Total', T, meses); b1.appendChild(trT);
    t1.appendChild(b1); w1.appendChild(t1); c1.appendChild(w1); raiz.appendChild(c1);

    // por projeto
    var c2 = el('div', 'gp-card'); c2.appendChild(el('h3', '', 'Agenda do Conecta por projeto'));
    c2.appendChild(el('p', 'gp-sub', 'Cada projeto ativo da carteira com a agenda do Conecta. Clique na linha para ver os consultores, o período de cada um e quem pediu a agenda.'));
    var w2 = el('div', 'gp-tablewrap'), t2 = el('table', 'gp-table'); t2.setAttribute('aria-label', 'Agenda do Conecta por projeto');
    var h2 = el('tr'); ['Projeto', 'GP', 'Fase', 'Término', 'Saldo h', 'Agenda futura', 'Agenda até', 'Pedido por', 'Situação'].concat(meses.map(rotMes)).forEach(function (t, i) { h2.appendChild(el('th', [4, 5].indexOf(i) >= 0 || i > 8 ? 'num' : '', t)); });
    var th2 = el('thead'); th2.appendChild(h2); t2.appendChild(th2);
    var b2 = el('tbody');
    var ordemSit = { 'Agenda futura sem saldo': 0, 'Agenda futura acima do saldo': 1, 'Sem agenda futura com saldo': 2, 'OK': 3, 'Sem projeto no Conecta': 4 };
    L.sort(function (a, b) { return (ordemSit[a.sit] - ordemSit[b.sit]) || (b.alertas.length - a.alertas.length) || (b.fut - a.fut); }).forEach(function (x) {
      var r = x.r, a = x.a, tr = el('tr', 'gp-click'); tr.setAttribute('data-key', encodeURIComponent(r.projeto));
      var pc = td(tr, '', 'gp-proj'); pc.appendChild(el('div', '', r.projeto)); pc.appendChild(el('div', 'gp-muted', r.cliente || ''));
      td(tr, r.gp || '—'); td(tr, r.fase); td(tr, fData(r.termino));
      var sc = td(tr, fH(x.saldo), 'num'); if (x.saldo < 0) sc.style.color = 'var(--color-bad)';
      td(tr, a && (a.projetos_conecta || []).length ? fH(x.fut) + ' · ' + (a.consultores_futuros || 0) + ' cons.' : '—', 'num');
      td(tr, a && a.ultimo_mes_futuro ? rotMes(a.ultimo_mes_futuro) : '—');
      var pp = td(tr, '');
      if (a && (a.solicitantes || []).length) {
        var fs = a.solicitantes.filter(function (s) { return s.futuras > 0; }); var lista = fs.length ? fs : a.solicitantes;
        pp.textContent = lista.slice(0, 2).map(function (s) { return (s.e_gp ? 'GP' : s.nome.split(' ')[0] + ' ' + s.nome.split(' ').slice(-1)[0]) + ' ' + fInt(fs.length ? s.futuras : s.horas) + ' h'; }).join(' · ') + (lista.length > 2 ? ' · +' + (lista.length - 2) : '');
        pp.title = 'Quem pediu (proprietário no Conecta): ' + a.solicitantes.map(function (s) { return s.nome + (s.e_gp ? ' (GP do projeto)' : '') + ': ' + fInt(s.horas) + ' h, ' + fInt(s.futuras) + ' h daqui para frente'; }).join(' · ');
      } else pp.textContent = '—';
      var st = td(tr, ''); if (x.sit !== 'OK') st.appendChild(tagEl(x.sit, SEV[x.sit])); x.alertas.forEach(function (al) { st.appendChild(tagEl(al, SEV_AL(al))); }); if (!st.childNodes.length) st.textContent = 'OK';
      meses.forEach(function (m) { var v = a && a.meses ? +a.meses[m] || 0 : 0; td(tr, v ? fInt(v) : '·', 'num'); });
      b2.appendChild(tr);
      var det = el('tr', 'gp-detail'); det.hidden = true;
      var dc = td(det, ''); dc.colSpan = 9 + meses.length;
      if (a && (a.detalhe || []).length) {
        dc.appendChild(el('div', '', 'Conecta: ' + (a.projetos_conecta || []).join(' + ') + ' · agenda de ' + rotMes(a.primeiro_mes) + ' a ' + rotMes(a.ultimo_mes) + ' · ' + fH(a.horas_agenda) + ' no período, ' + fH(a.horas_futuras) + ' daqui para frente.'));
        var ul = el('ul', 'agc-cons');
        a.detalhe.forEach(function (c) {
          ul.appendChild(el('li', '', c.consultor + (c.terceiro ? ' [terceiro]' : '') + ': ' + fH(c.horas) + (c.futuras ? ' (' + fH(c.futuras) + ' daqui para frente, até ' + rotMes(c.ate_futuro) + ')' : ' (sem agenda futura)') + ' · de ' + rotMes(c.de) + ' a ' + rotMes(c.ate) + ' · pedido por ' + (c.pedido_por || []).join(', ')));
        });
        dc.appendChild(ul);
      } else dc.textContent = 'Projeto não encontrado no LG Conecta (nenhum projeto do Conecta com o mesmo código).';
      b2.appendChild(det);
      tr.addEventListener('click', function () { det.hidden = !det.hidden; });
    });
    t2.appendChild(b2); w2.appendChild(t2); c2.appendChild(w2); raiz.appendChild(c2);
  }

  function linhaGp(tr, g, o, meses) {
    td(tr, g); td(tr, fInt(o.ativos), 'num'); td(tr, fInt(o.com), 'num');
    var s = td(tr, fInt(o.sem), 'num'); if (o.sem) s.style.color = 'var(--color-warn)';
    td(tr, fH(o.fut), 'num');
    var sc = td(tr, fH(o.saldo), 'num'); if (o.saldo < 0) sc.style.color = 'var(--color-bad)';
    var cob = o.saldo > 0 ? o.fut / o.saldo * 100 : null;
    var cc = td(tr, cob === null ? (o.fut > 0 ? 'sem saldo' : '—') : Math.round(cob).toLocaleString('pt-BR') + '%', 'num');
    if (cob === null ? o.fut > 0 : cob > 100) cc.style.color = 'var(--color-bad)'; else if (cob !== null && cob < 25) cc.style.color = 'var(--color-warn)';
    td(tr, o.fut > 0 ? Math.round(o.futGp / o.fut * 100) + '%' : '—', 'num');
    td(tr, fInt(o.alertas), 'num');
    meses.forEach(function (m) { var v = o.meses[m] || 0; td(tr, v ? fInt(v) : '·', 'num'); });
  }

  var css = '.agc-cab{margin:6px 0 4px}.agc-tit{font:400 26px/1.1 var(--fonte-titulo,"Bebas Neue"),sans-serif;margin:0 0 4px;letter-spacing:.02em}' +
    '.agc-cons{margin:6px 0 0;padding-left:18px;columns:2;column-gap:28px}.agc-cons li{break-inside:avoid;margin-bottom:3px}' +
    '@media (max-width:900px){.agc-cons{columns:1}}#agc{margin-bottom:22px}#agc td:first-child{min-width:170px}#agc table[aria-label="Agenda do Conecta por projeto"] td:first-child{min-width:260px}#agc th{white-space:nowrap}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function registrar() {
    if (!window.dash || !dash.draw) return setTimeout(registrar, 50);
    dash.draw('agc', function (raiz) { desenhar(raiz); });
  }
  registrar();
  window.GP_alocSevExtra = SEV;
})();
