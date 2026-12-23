/* Seção Agenda: agenda dos consultores (portal LG - Agenda & Solicitações) × carteira EP 2.2.
   - A planilha exportada do portal é lida no navegador do administrador, agregada por
     GP solicitante × consultor × mês e publicada no banco (função carregar_agenda).
   - Cada pessoa lê só o que as regras do banco liberam: GP vê a agenda que ele pediu;
     liderança e administrador veem tudo, inclusive as horas dos mesmos consultores com outras equipes. */
(function () {
  'use strict';
  var ATIVAS = ['Em planejamento', 'Em andamento', 'Homologação', 'Em encerramento', 'Paralisado'];
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var OUTRAS = '(outras equipes)';

  // ---------------- utilitários ----------------
  function $(id) { return document.getElementById(id); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function tokens(s) { return norm(String(s || '').replace(/\(.*?\)/g, ' ')).split(/[^a-z]+/).filter(Boolean); }
  function fH(v) { return Math.round(v || 0).toLocaleString('pt-BR') + ' h'; }
  function fN(v) { return Math.round(v || 0).toLocaleString('pt-BR'); }
  function fPct(v) { return v == null || !isFinite(v) ? '—' : Math.round(v * 100).toLocaleString('pt-BR') + '%'; }
  function rotMes(iso) { var p = iso.split('-'); return MESES[+p[1] - 1] + '/' + p[0].slice(2); }
  function dataBr(iso) { if (!iso) return '—'; var p = String(iso).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  /** Converte o texto de horas do portal em horas decimais: "8 horas", "1,5 horas", "30min", "1h30min". */
  function horas(v) {
    if (typeof v === 'number') return v;
    var s = norm(v).replace(/\s+/g, '');
    if (!s) return 0;
    var m = s.match(/^(\d+(?:[.,]\d+)?)h(?:oras?)?(\d+(?:[.,]\d+)?)min/);
    if (m) return parseFloat(m[1].replace(',', '.')) + parseFloat(m[2].replace(',', '.')) / 60;
    m = s.match(/^(\d+(?:[.,]\d+)?)min/);
    if (m) return parseFloat(m[1].replace(',', '.')) / 60;
    m = s.match(/^(\d+(?:[.,]\d+)?)(?:h|hora|horas)?$/) || s.match(/^(\d+(?:[.,]\d+)?)/);
    return m ? parseFloat(m[1].replace(',', '.')) : 0;
  }
  function codigoProjeto(s) { var m = String(s || '').match(/(?:^|[^\d])(\d{7,8})(?!\d)/); return m ? m[1] : null; }
  // Excel guarda data como número de dias desde 1899-12-30; a planilha do portal já vem no horário de Brasília.
  function serialParaISO(v) {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
    var s = String(v || '').trim(), m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[0] : null;
  }
  function mesDe(iso) { return iso.slice(0, 7) + '-01'; }

  /** Liga quem pediu a agenda ao GP da carteira: todos os nomes do solicitante precisam estar no nome do GP. */
  function ligarSolicitante(solicitante, gps) {
    var t = tokens(solicitante);
    if (t.length < 2) return null;
    var achados = gps.filter(function (g) { var tg = tokens(g); return t.every(function (x) { return tg.indexOf(x) >= 0; }); });
    return achados.length === 1 ? achados[0] : null;
  }

  /** Agrega as linhas da planilha (primeira linha = cabeçalho). Função pura: testada fora do navegador. */
  function agregar(linhas, carteira) {
    carteira = carteira || [];
    // só GPs com pelo menos um projeto ativo recebem agenda pelo nome de quem pediu
    var gps = []; carteira.forEach(function (p) { if (ATIVAS.indexOf(p.fase) >= 0 && p.gp && gps.indexOf(p.gp) < 0) gps.push(p.gp); });
    var porCodigo = {}; carteira.forEach(function (p) { var c = codigoProjeto(p.projeto); if (c) porCodigo[c] = p; });
    var cab = (linhas[0] || []).map(function (c) { return norm(c); });
    function col(nome) { var n = norm(nome); for (var i = 0; i < cab.length; i++) if (cab[i].indexOf(n) === 0) return i; return -1; }
    var C = {
      cancelado: col('Cancelado'), profissional: col('Profissional'), inicio: col('Data Início'),
      horas: col('Horas Alocadas'), he: col('Horas Extras'), forecast: col('É Forecast'),
      criacao: col('Data de Criação'), solicitante: col('Solicitado por'), projeto: col('Projeto Local')
    };
    var faltam = Object.keys(C).filter(function (k) { return C[k] < 0 && k !== 'projeto' && k !== 'he' && k !== 'forecast'; });
    if (faltam.length) return { erro: 'A planilha não parece ser a exportação de "Itens Diários Alocações" do portal (faltam colunas: ' + faltam.join(', ') + ').' };

    var corpo = linhas.slice(1).filter(function (r) { return r && r.length && r[C.profissional] != null && r[C.profissional] !== ''; });
    var criacoes = corpo.map(function (r) { return serialParaISO(r[C.criacao]); }).filter(Boolean).sort();
    var ref = criacoes[criacoes.length - 1];
    if (!ref) return { erro: 'Não encontrei a data de criação das alocações na planilha.' };

    var mapaSol = {}, ligados = {}, comProjeto = 0, futuras = 0, horasFut = 0, canceladas = 0, porProjetoH = 0, comMinutos = 0;
    var agg = {}; // chave gp|solicitante|profissional|mes
    var outrasPorProf = {}; // profissional -> mes -> {h, he, f, n}
    corpo.forEach(function (r) {
      if (C.projeto >= 0 && r[C.projeto]) comProjeto++;
      if (norm(r[C.cancelado]) !== 'nao') { canceladas++; return; }
      var ini = serialParaISO(r[C.inicio]);
      if (!ini || ini < ref) return;
      if (/min/.test(norm(r[C.horas]))) comMinutos++;
      var h = horas(r[C.horas]), he = C.he >= 0 ? horas(r[C.he]) : 0, f = C.forecast >= 0 && norm(r[C.forecast]) === 'sim' ? h : 0;
      futuras++; horasFut += h;
      var sol = String(r[C.solicitante] || '').replace(/\s*\(.*?\)\s*$/, '').trim() || '(sem solicitante)';
      if (!(sol in mapaSol)) mapaSol[sol] = ligarSolicitante(sol, gps);
      var proj = C.projeto >= 0 ? porCodigo[codigoProjeto(r[C.projeto])] : null;
      var gp = proj ? proj.gp : mapaSol[sol], origem = proj ? 'projeto' : 'solicitante';
      var prof = String(r[C.profissional]).trim(), mes = mesDe(ini);
      if (proj) porProjetoH += h;
      if (gp) {
        var nomeProj = proj ? proj.projeto : '';
        var k = gp + '|' + sol + '|' + prof + '|' + mes + '|' + nomeProj;
        var a = agg[k] || (agg[k] = { gp: gp, solicitante: sol, profissional: prof, mes: mes, projeto: nomeProj, origem: origem, horas: 0, horas_forecast: 0, horas_extras: 0, alocacoes: 0 });
        a.horas += h; a.horas_forecast += f; a.horas_extras += he; a.alocacoes++;
        ligados[gp] = true;
      } else {
        var o = (outrasPorProf[prof] = outrasPorProf[prof] || {});
        var b = o[mes] || (o[mes] = { horas: 0, horas_forecast: 0, horas_extras: 0, alocacoes: 0 });
        b.horas += h; b.horas_forecast += f; b.horas_extras += he; b.alocacoes++;
      }
    });
    var saida = Object.keys(agg).map(function (k) { return agg[k]; });
    var profsCarteira = {}; saida.forEach(function (a) { profsCarteira[a.profissional] = true; });
    var horasCarteira = saida.reduce(function (s, a) { return s + a.horas; }, 0);
    // horas desses mesmos consultores pedidas por outras equipes (só liderança e administrador enxergam)
    Object.keys(outrasPorProf).forEach(function (prof) {
      if (!profsCarteira[prof]) return;
      Object.keys(outrasPorProf[prof]).forEach(function (mes) {
        var b = outrasPorProf[prof][mes];
        saida.push({ gp: null, solicitante: OUTRAS, projeto: '', origem: 'outras', profissional: prof, mes: mes, horas: b.horas, horas_forecast: b.horas_forecast, horas_extras: b.horas_extras, alocacoes: b.alocacoes });
      });
    });
    saida.forEach(function (a) { ['horas', 'horas_forecast', 'horas_extras'].forEach(function (c) { a[c] = Math.round(a[c] * 100) / 100; }); });

    var solicitantesLigados = Object.keys(mapaSol).filter(function (s) { return mapaSol[s]; });
    var gpsSem = gps.filter(function (g) { return !ligados[g]; });
    var minCri = criacoes[0];
    var checks = [
      { ok: true, t: fN(corpo.length) + ' alocações lidas. Exportação de ' + dataBr(ref) + '.' },
      corpo.length >= 99000
        ? { aviso: true, t: 'O portal exporta no máximo 100 mil linhas: esta planilha tem alocações criadas de ' + dataBr(minCri) + ' a ' + dataBr(ref) + '. Agenda criada antes disso não entra.' }
        : { ok: true, t: 'Alocações criadas de ' + dataBr(minCri) + ' a ' + dataBr(ref) + '.' },
      { ok: true, t: fN(futuras) + ' alocações de ' + dataBr(ref) + ' em diante, sem as canceladas: ' + fH(horasFut) + '.' },
      solicitantesLigados.length
        ? { ok: true, t: 'Pedidos de ' + Object.keys(ligados).length + ' GPs da carteira ligados: ' + fH(horasCarteira) + ', ' + Object.keys(profsCarteira).length + ' consultores. Quem pediu → GP: ' + solicitantesLigados.map(function (s) { return s + ' → ' + mapaSol[s]; }).join('; ') + '.' }
        : { erro: true, t: 'Nenhum pedido de agenda foi ligado a um GP da carteira. Confira se a carteira está carregada.' },
      gpsSem.length ? { aviso: true, t: 'Sem pedidos de agenda no próprio nome: ' + gpsSem.join(', ') + '. A agenda desses projetos é pedida por outra pessoa.' } : { ok: true, t: 'Todos os GPs têm pedidos de agenda.' },
      { aviso: comProjeto / Math.max(corpo.length, 1) < 0.5, ok: comProjeto / Math.max(corpo.length, 1) >= 0.5, t: 'Projeto preenchido em ' + fPct(comProjeto / Math.max(corpo.length, 1)) + ' das linhas; ' + fH(porProjetoH) + ' futuras ligadas a um projeto da carteira pelo código. O restante é ligado pelo GP que pediu (o portal só mostra o projeto das solicitações que você enxerga).' },
      { ok: true, t: comMinutos + ' alocações registradas em minutos ("30min", "1h30min") convertidas para horas.' }
    ];
    return { data_ref: ref, linhas_arquivo: corpo.length, linhas: saida, verificacoes: checks, horas_carteira: horasCarteira, canceladas: canceladas };
  }

  // ---------------- tela ----------------
  var estado = { linhas: [], carga: null, perfil: null, projetos: [], meses: 6 };

  function mesesVisiveis() {
    var base = estado.carga ? estado.carga.data_ref : new Date().toISOString().slice(0, 10);
    var y = +base.slice(0, 4), m = +base.slice(5, 7) - 1, out = [];
    for (var i = 0; i < estado.meses; i++) { var d = new Date(Date.UTC(y, m + i, 1)); out.push(d.toISOString().slice(0, 10)); }
    return out;
  }
  function gpGlobal() { try { return window.dash && dash.params ? dash.params().gp || null : null; } catch (e) { return null; } }
  function gpSelecionado() { var g = gpGlobal(); if (g) return g; var s = $('ag-gp'); return s && s.value ? s.value : null; }
  function soma(rs, f) { return rs.reduce(function (s, r) { return s + (+r[f] || 0); }, 0); }

  function desenhar() {
    var vazio = !estado.carga;
    $('ag-vazio').hidden = !vazio;
    $('ag-conteudo').hidden = vazio;
    $('ag-sub').textContent = vazio
      ? 'Agenda dos consultores pedida pelos GPs da carteira, do portal LG - Agenda & Solicitações.'
      : 'Agenda exportada do portal em ' + dataBr(estado.carga.data_ref) + ' (carregada em ' + new Date(estado.carga.quando).toLocaleString('pt-BR') + '). Horas de ' + dataBr(estado.carga.data_ref) + ' em diante, sem as canceladas.';
    if (vazio) return;

    var veTudo = estado.perfil.papel !== 'gp';
    var gpSel = veTudo ? gpSelecionado() : estado.perfil.gp_nome;
    var sel = $('ag-gp');
    if (sel) {
      sel.disabled = !!gpGlobal();
      if (gpGlobal()) sel.value = gpGlobal();
      else if (estado.vindoDoGlobal) sel.value = ''; // o filtro do painel foi limpo: volta a mostrar todos
      estado.vindoDoGlobal = !!gpGlobal();
      gpSel = veTudo ? gpSelecionado() : estado.perfil.gp_nome;
    }
    $('ag-filtro-global').hidden = !gpGlobal();
    var meses = mesesVisiveis(), ultimo = meses[meses.length - 1];
    var cart = estado.linhas.filter(function (r) { return r.gp && (!gpSel || r.gp === gpSel); });
    var outras = estado.linhas.filter(function (r) { return !r.gp; });

    // carteira do Salesforce: saldo LÍQUIDO (mesma regra da Visão geral) e último término por GP
    var porGp = {};
    estado.projetos.forEach(function (p) {
      if (ATIVAS.indexOf(p.fase) < 0) return;
      var g = porGp[p.gp] || (porGp[p.gp] = { gp: p.gp, ativos: 0, saldo: 0, ag: 0, agAteFim: 0, meses: {}, fim: '' });
      g.ativos++; g.saldo += +p.saldo_horas_fat || 0;
      if (p.termino && p.termino > g.fim) g.fim = p.termino;
    });
    estado.linhas.forEach(function (r) {
      if (!r.gp) return;
      var g = porGp[r.gp] || (porGp[r.gp] = { gp: r.gp, ativos: 0, saldo: 0, ag: 0, agAteFim: 0, meses: {}, fim: '' });
      g.ag += +r.horas; g.meses[r.mes] = (g.meses[r.mes] || 0) + +r.horas;
      if (g.fim && r.mes <= g.fim) g.agAteFim += +r.horas;
    });

    // atribuição incerta: horas ligadas só pelo nome de quem pediu, e horas em GPs sem saldo na carteira
    var tot = soma(cart, 'horas');
    var hSol = soma(cart.filter(function (r) { return r.origem !== 'projeto'; }), 'horas');
    var hSemSaldo = soma(cart.filter(function (r) { var g = porGp[r.gp]; return !g || g.saldo <= 0; }), 'horas');
    var porProjeto = tot > 0 && hSol / tot < 0.1;
    var aviso = $('ag-aviso');
    aviso.classList.toggle('ag-aviso-ok', porProjeto);
    aviso.replaceChildren();
    if (porProjeto) {
      aviso.appendChild(el('b', '', 'Agenda por projeto. '));
      aviso.appendChild(document.createTextNode(fPct((tot - hSol) / tot) + ' das horas estão ligadas ao projeto pelo código que aparece no portal e no Salesforce. Dá para usar na decisão de alocação, conferindo o saldo de cada projeto na tabela “Agenda por projeto”.'));
    } else {
      aviso.appendChild(el('b', '', 'Agenda indicativa. '));
      aviso.appendChild(document.createTextNode(fPct(tot ? hSol / tot : 0) + ' das horas estão ligadas à carteira só pelo nome do GP que pediu a agenda, não pelo projeto, e ' + fPct(tot ? hSemSaldo / tot : 0) + ' caem em GPs sem saldo na carteira EP 2.2 (provavelmente agenda de projetos de outras carteiras). Use para conversar com os GPs, não para decidir alocação por projeto, até a agenda chegar por projeto (prompt docs/prompt_slack_agenda.md ou leitura das Solicitações no portal).'));
    }

    // números do topo
    var mes1 = soma(cart.filter(function (r) { return r.mes === meses[0] || r.mes === meses[1]; }), 'horas');
    var profs = {}; cart.forEach(function (r) { profs[r.profissional] = true; });
    var gpsVis = Object.keys(porGp).map(function (k) { return porGp[k]; }).filter(function (g) { return !gpSel || g.gp === gpSel; });
    var saldo = gpsVis.reduce(function (s, g) { return s + g.saldo; }, 0);
    var agFim = gpsVis.reduce(function (s, g) { return s + g.agAteFim; }, 0);
    $('ag-t-horas').textContent = fH(tot);
    $('ag-t-proximos').textContent = fH(mes1);
    $('ag-t-proximos-n').textContent = rotMes(meses[0]) + ' e ' + rotMes(meses[1]);
    $('ag-t-cons').textContent = fN(Object.keys(profs).length);
    $('ag-t-cob').textContent = saldo > 0 ? fPct(agFim / saldo) : 'sem saldo';
    $('ag-t-cob-n').textContent = 'agendado até o último término (' + fH(agFim) + ') ÷ saldo líquido de ' + fH(saldo);
    var tileCob = $('ag-t-cob').parentNode;
    tileCob.classList.toggle('is-bad', saldo <= 0 || agFim / saldo > 1);
    tileCob.classList.toggle('is-warn', saldo > 0 && agFim / saldo < 0.25);
    var hOut = soma(outras.filter(function (r) { return profs[r.profissional]; }), 'horas');
    $('ag-t-outras').parentNode.hidden = !veTudo;
    $('ag-t-outras').textContent = fH(hOut);

    // agenda × saldo por GP
    var listaGp = gpsVis.slice().sort(function (a, b) { return b.ag - a.ag || b.saldo - a.saldo; });
    var head = $('ag-gps-head'); head.replaceChildren();
    var cab = ['GP', 'Ativos', 'Saldo líquido', 'Último término', 'Agendado até lá', 'Agenda ÷ saldo'].concat(meses.map(rotMes)).concat(['Depois', 'Sinal']);
    cab.forEach(function (t, i) { head.appendChild(el('th', i > 0 && i !== 3 && i < cab.length - 1 ? 'num' : '', t)); });
    var tb = $('ag-gps'); tb.replaceChildren();
    var T = { ativos: 0, saldo: 0, agAteFim: 0, meses: {}, depois: 0 };
    listaGp.forEach(function (g) {
      var tr = el('tr', veTudo && !gpGlobal() ? 'gp-click' : '');
      tr.appendChild(el('td', 'ag-nome', g.gp));
      tr.appendChild(el('td', 'num', fN(g.ativos)));
      var sc = el('td', 'num', fN(g.saldo)); if (g.saldo < 0) sc.style.color = 'var(--color-bad)'; tr.appendChild(sc);
      tr.appendChild(el('td', '', g.fim ? dataBr(g.fim) : '—'));
      tr.appendChild(el('td', 'num', fN(g.agAteFim)));
      var r = g.saldo > 0 ? g.agAteFim / g.saldo : null;
      var c = el('td', 'num'); c.appendChild(el('span', 'gp-pill', r == null ? '—' : r > 10 ? '> 1.000%' : fPct(r)));
      var bar = el('i', 'gp-mini'); bar.style.width = Math.min(60, Math.round((r || 0) * 40)) + 'px';
      bar.style.background = r == null ? 'var(--linha)' : r > 1 ? 'var(--color-bad)' : r < 0.25 ? 'var(--color-warn)' : 'var(--azul)';
      c.appendChild(bar); tr.appendChild(c);
      var depois = 0;
      Object.keys(g.meses).forEach(function (m) { if (m > ultimo) depois += g.meses[m]; });
      meses.forEach(function (m) { tr.appendChild(el('td', 'num', g.meses[m] ? fN(g.meses[m]) : '·')); T.meses[m] = (T.meses[m] || 0) + (g.meses[m] || 0); });
      tr.appendChild(el('td', 'num', depois ? fN(depois) : '·'));
      T.ativos += g.ativos; T.saldo += g.saldo; T.agAteFim += g.agAteFim; T.depois += depois;
      var s = el('td');
      if (!g.ag && g.ativos) s.appendChild(el('span', 'gp-tag info', 'Sem pedidos no próprio nome'));
      else if (!g.ativos && g.ag) s.appendChild(el('span', 'gp-tag info', 'Sem projeto ativo na carteira'));
      else if (g.saldo <= 0 && g.ag > 0) s.appendChild(el('span', 'gp-tag warn', 'Agenda sem saldo na carteira'));
      else if (r > 1) s.appendChild(el('span', 'gp-tag bad', 'Agenda acima do saldo'));
      else if (r != null && r < 0.25 && g.ativos) s.appendChild(el('span', 'gp-tag warn', 'Pouca agenda para o saldo'));
      tr.appendChild(s);
      if (veTudo && !gpGlobal()) tr.addEventListener('click', function () { $('ag-gp').value = gpSel === g.gp ? '' : g.gp; desenhar(); });
      tb.appendChild(tr);
    });
    if (listaGp.length > 1) {
      var tt = el('tr', 'gp-total');
      [ 'Total', fN(T.ativos), fN(T.saldo), '', fN(T.agAteFim), T.saldo > 0 ? fPct(T.agAteFim / T.saldo) : '—' ].forEach(function (v, i) { tt.appendChild(el('td', i > 0 && i !== 3 ? 'num' : '', v)); });
      meses.forEach(function (m) { tt.appendChild(el('td', 'num', fN(T.meses[m] || 0))); });
      tt.appendChild(el('td', 'num', fN(T.depois))); tt.appendChild(el('td', '', ''));
      tb.appendChild(tt);
    }
    if (!listaGp.length) { var tr0 = el('tr'); var td0 = el('td', 'gp-muted', 'Nenhum dado para este filtro.'); td0.colSpan = cab.length; tr0.appendChild(td0); tb.appendChild(tr0); }

    // agenda por projeto (só quando a exportação traz o projeto)
    var porProj = {};
    cart.forEach(function (r) { if (!r.projeto) return; var p = porProj[r.projeto] || (porProj[r.projeto] = { projeto: r.projeto, gp: r.gp, h: 0, meses: {}, profs: {} }); p.h += +r.horas; p.meses[r.mes] = (p.meses[r.mes] || 0) + +r.horas; p.profs[r.profissional] = true; });
    var lpj = Object.keys(porProj).map(function (k) { return porProj[k]; }).sort(function (a, b) { return b.h - a.h; });
    $('ag-card-proj').hidden = !lpj.length;
    if (lpj.length) {
      var saldoProj = {}; estado.projetos.forEach(function (p) { saldoProj[p.projeto] = +p.saldo_horas_fat || 0; });
      var ph = $('ag-proj-head'); ph.replaceChildren();
      ['Projeto', 'GP', 'Consultores', 'Saldo líquido', 'Agendado', 'Agenda ÷ saldo'].concat(meses.map(rotMes)).forEach(function (t, i) { ph.appendChild(el('th', i >= 2 ? 'num' : '', t)); });
      var pb = $('ag-proj'); pb.replaceChildren();
      lpj.forEach(function (p) {
        var tr = el('tr'); var sp = saldoProj[p.projeto] || 0;
        tr.appendChild(el('td', 'ag-nome', p.projeto)); tr.appendChild(el('td', 'gp-muted', p.gp));
        tr.appendChild(el('td', 'num', fN(Object.keys(p.profs).length)));
        var sc = el('td', 'num', fN(sp)); if (sp < 0) sc.style.color = 'var(--color-bad)'; tr.appendChild(sc);
        tr.appendChild(el('td', 'num', fN(p.h)));
        var rr = el('td', 'num', sp > 0 ? fPct(p.h / sp) : 'sem saldo'); if (sp <= 0 || p.h > sp) rr.style.color = 'var(--color-bad)'; tr.appendChild(rr);
        meses.forEach(function (m) { tr.appendChild(el('td', 'num', p.meses[m] ? fN(p.meses[m]) : '·')); });
        pb.appendChild(tr);
      });
    }

    // consultores × mês
    var porProf = {};
    cart.forEach(function (r) {
      var p = porProf[r.profissional] || (porProf[r.profissional] = { nome: r.profissional, meses: {}, tot: 0, gps: {}, outras: 0 });
      p.meses[r.mes] = (p.meses[r.mes] || 0) + +r.horas; p.tot += +r.horas; p.gps[r.gp] = true;
    });
    outras.forEach(function (r) { if (porProf[r.profissional] && r.mes <= ultimo) porProf[r.profissional].outras += +r.horas; });
    var lp = Object.keys(porProf).map(function (k) { return porProf[k]; }).sort(function (a, b) { return b.tot - a.tot; });
    var maxH = 0; lp.forEach(function (p) { meses.forEach(function (m) { maxH = Math.max(maxH, p.meses[m] || 0); }); });
    var hh = $('ag-heat-head'); hh.replaceChildren();
    var cols = ['Consultor', 'GP que pediu'].concat(meses.map(rotMes)).concat(['Total']).concat(veTudo ? ['Outras equipes'] : []);
    cols.forEach(function (t, i) { hh.appendChild(el('th', i >= 2 ? 'num' : '', t)); });
    var hb = $('ag-heat'); hb.replaceChildren();
    lp.forEach(function (p) {
      var tr = el('tr');
      tr.appendChild(el('td', 'ag-nome', p.nome));
      tr.appendChild(el('td', 'gp-muted', Object.keys(p.gps).join(', ')));
      meses.forEach(function (m) {
        var v = p.meses[m] || 0, td = el('td', 'num ag-cel', v ? fN(v) : '·');
        if (v) { var a = 0.12 + 0.78 * (v / (maxH || 1)); td.style.background = 'rgba(34,83,204,' + a.toFixed(2) + ')'; td.style.color = a > 0.5 ? '#fff' : 'var(--tinta)'; }
        tr.appendChild(td);
      });
      tr.appendChild(el('td', 'num', fN(p.tot)));
      if (veTudo) tr.appendChild(el('td', 'num gp-muted', p.outras ? fN(p.outras) : '·'));
      hb.appendChild(tr);
    });
    if (!lp.length) { var tr1 = el('tr'); var td1 = el('td', 'gp-muted', 'Nenhum consultor agendado para este filtro.'); td1.colSpan = cols.length; tr1.appendChild(td1); hb.appendChild(tr1); }
  }

  async function carregar() {
    var app = window.GP_app; if (!app) return;
    estado.perfil = app.perfil; estado.projetos = app.projetos || [];
    var r = await Promise.all([
      app.sb.from('agenda_cargas').select('data_ref, quando, linhas, horas_carteira, verificacoes').order('quando', { ascending: false }).limit(1),
      window.GP_lerTudo(function () { return app.sb.from('agenda').select('gp, solicitante, profissional, mes, horas, horas_forecast, horas_extras, alocacoes, projeto, origem').order('id'); })
    ]);
    estado.carga = r[0].data && r[0].data[0] || null;
    estado.linhas = r[1].data || [];
    var sel = $('ag-gp');
    var veTudo = estado.perfil.papel !== 'gp';
    $('ag-gp-wrap').hidden = !veTudo;
    if (veTudo) {
      var gps = {}; estado.projetos.forEach(function (p) { if (ATIVAS.indexOf(p.fase) >= 0) gps[p.gp] = true; });
      estado.linhas.forEach(function (x) { if (x.gp) gps[x.gp] = true; });
      var atual = sel.value;
      sel.replaceChildren(new Option('Todos os GPs', ''));
      Object.keys(gps).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }).forEach(function (g) { sel.appendChild(new Option(g, g)); });
      sel.value = atual;
    }
    desenhar();
  }

  // ---------------- carga pelo administrador ----------------
  var pronta = null;
  function carregarBiblioteca() {
    return new Promise(function (ok, falha) {
      if (window.XLSX) return ok();
      var s = document.createElement('script'); s.src = 'assets/xlsx.full.min.js'; s.onload = ok; s.onerror = falha; document.head.appendChild(s);
    });
  }
  function mostrarChecks(lista) {
    var ul = $('ag-checks'); ul.replaceChildren();
    lista.forEach(function (c) { ul.appendChild(el('li', c.erro ? 'erro' : c.aviso ? 'aviso' : 'ok', c.t)); });
  }
  function msg(t, tipo) { var m = $('ag-carga-msg'); m.textContent = t || ''; m.className = 'ac-msg' + (tipo ? ' ' + tipo : ''); }

  function ligarAdmin() {
    var inp = $('ag-arquivo'); if (!inp || inp.dataset.ligado) return; inp.dataset.ligado = '1';
    inp.addEventListener('change', async function () {
      pronta = null; $('ag-publicar').disabled = true; mostrarChecks([]); msg('');
      var f = inp.files && inp.files[0]; if (!f) return;
      msg('Lendo a planilha… (uma exportação de 100 mil linhas leva alguns segundos)');
      try {
        await carregarBiblioteca();
        var wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: false });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var linhas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
        var res = agregar(linhas, window.GP_app.projetos || []);
        if (res.erro) { msg(res.erro, 'erro'); return; }
        mostrarChecks(res.verificacoes);
        if (res.verificacoes.some(function (c) { return c.erro; })) { msg('Corrija os pontos em vermelho antes de publicar.', 'erro'); return; }
        res.arquivo = f.name;
        pronta = res; $('ag-publicar').disabled = false;
        msg('Conferido. Clique em Publicar agenda para substituir a agenda atual.', 'ok');
      } catch (e) { msg('Não foi possível ler a planilha: ' + (e && e.message || e), 'erro'); }
    });
    $('ag-publicar').addEventListener('click', async function () {
      if (!pronta) return;
      var b = this; b.disabled = true; msg('Publicando…');
      var p = { data_ref: pronta.data_ref, arquivo: pronta.arquivo, linhas_arquivo: pronta.linhas_arquivo, linhas: pronta.linhas,
        verificacoes: pronta.verificacoes.map(function (c) { return c.t; }) };
      var r = await window.GP_app.sb.rpc('carregar_agenda', { p: p });
      if (r.error) { b.disabled = false; msg('Falhou: ' + r.error.message, 'erro'); return; }
      msg('Agenda publicada: ' + fH(r.data.horas_carteira) + ' pedidas pelos GPs da carteira, exportação de ' + dataBr(r.data.data_ref) + '.', 'ok');
      pronta = null; inp.value = '';
      await carregar();
    });
  }

  var iniciado = false;
  function iniciar() {
    if (iniciado || !window.GP_app) return; iniciado = true;
    $('ag-gp').addEventListener('change', desenhar);
    $('ag-meses').addEventListener('change', function () { estado.meses = +this.value; desenhar(); });
    if (window.dash && dash.onData) dash.onData(function () { if (estado.perfil) desenhar(); }); // o filtro global de GP vale aqui também
    carregar();
    if (window.GP_app.perfil.papel === 'admin') ligarAdmin();
  }
  document.addEventListener('gp:pronto', iniciar);
  iniciar(); // o login pode ter terminado antes deste arquivo carregar

  window.GP_agenda = { agregar: agregar, ligarSolicitante: ligarSolicitante };
})();
