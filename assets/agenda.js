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
  function horas(v) {
    if (typeof v === 'number') return v;
    var m = String(v == null ? '' : v).replace(/\./g, '').match(/-?\d+(?:,\d+)?/);
    return m ? parseFloat(m[0].replace(',', '.')) : 0;
  }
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
  function agregar(linhas, gps) {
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

    var mapaSol = {}, ligados = {}, comProjeto = 0, futuras = 0, horasFut = 0, canceladas = 0;
    var agg = {}; // chave gp|solicitante|profissional|mes
    var outrasPorProf = {}; // profissional -> mes -> {h, he, f, n}
    corpo.forEach(function (r) {
      if (C.projeto >= 0 && r[C.projeto]) comProjeto++;
      if (norm(r[C.cancelado]) !== 'nao') { canceladas++; return; }
      var ini = serialParaISO(r[C.inicio]);
      if (!ini || ini < ref) return;
      var h = horas(r[C.horas]), he = C.he >= 0 ? horas(r[C.he]) : 0, f = C.forecast >= 0 && norm(r[C.forecast]) === 'sim' ? h : 0;
      futuras++; horasFut += h;
      var sol = String(r[C.solicitante] || '').replace(/\s*\(.*?\)\s*$/, '').trim() || '(sem solicitante)';
      if (!(sol in mapaSol)) mapaSol[sol] = ligarSolicitante(sol, gps);
      var gp = mapaSol[sol], prof = String(r[C.profissional]).trim(), mes = mesDe(ini);
      if (gp) {
        var k = gp + '|' + sol + '|' + prof + '|' + mes;
        var a = agg[k] || (agg[k] = { gp: gp, solicitante: sol, profissional: prof, mes: mes, horas: 0, horas_forecast: 0, horas_extras: 0, alocacoes: 0 });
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
        saida.push({ gp: null, solicitante: OUTRAS, profissional: prof, mes: mes, horas: b.horas, horas_forecast: b.horas_forecast, horas_extras: b.horas_extras, alocacoes: b.alocacoes });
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
      { aviso: comProjeto / Math.max(corpo.length, 1) < 0.5, ok: comProjeto / Math.max(corpo.length, 1) >= 0.5, t: 'Projeto preenchido em ' + fPct(comProjeto / Math.max(corpo.length, 1)) + ' das linhas (o portal só mostra o projeto das solicitações que você enxerga).' }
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
  function gpSelecionado() { var s = $('ag-gp'); return s && s.value ? s.value : null; }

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
    var meses = mesesVisiveis(), ultimo = meses[meses.length - 1];
    var cart = estado.linhas.filter(function (r) { return r.gp && (!gpSel || r.gp === gpSel); });
    var outras = estado.linhas.filter(function (r) { return !r.gp; });

    // números do topo
    var tot = cart.reduce(function (s, r) { return s + +r.horas; }, 0);
    var mes1 = cart.filter(function (r) { return r.mes === meses[0] || r.mes === meses[1]; }).reduce(function (s, r) { return s + +r.horas; }, 0);
    var profs = {}; cart.forEach(function (r) { profs[r.profissional] = true; });
    var projAtivos = estado.projetos.filter(function (p) { return ATIVAS.indexOf(p.fase) >= 0 && (!gpSel || p.gp === gpSel); });
    var saldo = projAtivos.reduce(function (s, p) { return s + Math.max(+p.saldo_horas_fat || 0, 0); }, 0);
    $('ag-t-horas').textContent = fH(tot);
    $('ag-t-proximos').textContent = fH(mes1);
    $('ag-t-proximos-n').textContent = rotMes(meses[0]) + ' e ' + rotMes(meses[1]);
    $('ag-t-cons').textContent = fN(Object.keys(profs).length);
    $('ag-t-cob').textContent = saldo ? fPct(tot / saldo) : '—';
    $('ag-t-cob-n').textContent = 'agendado ÷ ' + fH(saldo) + ' de saldo faturável';
    var tileCob = $('ag-t-cob').parentNode;
    tileCob.classList.toggle('is-bad', saldo > 0 && tot / saldo > 1);
    tileCob.classList.toggle('is-warn', saldo > 0 && tot / saldo < 0.25);
    var hOut = outras.filter(function (r) { return profs[r.profissional]; }).reduce(function (s, r) { return s + +r.horas; }, 0);
    $('ag-t-outras').parentNode.hidden = !veTudo;
    $('ag-t-outras').textContent = fH(hOut);

    // agenda × saldo por GP
    var porGp = {};
    estado.projetos.forEach(function (p) {
      if (ATIVAS.indexOf(p.fase) < 0) return;
      var g = porGp[p.gp] || (porGp[p.gp] = { gp: p.gp, ativos: 0, saldo: 0, ag: 0, meses: {} });
      g.ativos++; g.saldo += Math.max(+p.saldo_horas_fat || 0, 0);
    });
    estado.linhas.forEach(function (r) {
      if (!r.gp) return;
      var g = porGp[r.gp] || (porGp[r.gp] = { gp: r.gp, ativos: 0, saldo: 0, ag: 0, meses: {} });
      g.ag += +r.horas; g.meses[r.mes] = (g.meses[r.mes] || 0) + +r.horas;
    });
    var listaGp = Object.keys(porGp).map(function (k) { return porGp[k]; })
      .filter(function (g) { return !gpSel || g.gp === gpSel; })
      .sort(function (a, b) { return b.ag - a.ag || b.saldo - a.saldo; });
    var head = $('ag-gps-head'); head.replaceChildren();
    ['GP', 'Ativos', 'Saldo faturável', 'Agendado', 'Agenda ÷ saldo'].concat(meses.map(rotMes)).concat(['Depois', 'Sinal']).forEach(function (t, i) {
      head.appendChild(el('th', i > 0 && i < 5 + meses.length + 1 ? 'num' : '', t));
    });
    var tb = $('ag-gps'); tb.replaceChildren();
    listaGp.forEach(function (g) {
      var tr = el('tr', veTudo ? 'gp-click' : '');
      tr.appendChild(el('td', 'ag-nome', g.gp));
      tr.appendChild(el('td', 'num', fN(g.ativos)));
      tr.appendChild(el('td', 'num', fN(g.saldo)));
      tr.appendChild(el('td', 'num', fN(g.ag)));
      var r = g.saldo ? g.ag / g.saldo : null;
      var c = el('td', 'num'); c.appendChild(el('span', 'gp-pill', r != null && r > 10 ? '> 1.000%' : fPct(r)));
      var bar = el('i', 'gp-mini'); bar.style.width = Math.min(60, Math.round((r || 0) * 40)) + 'px';
      bar.style.background = r == null ? 'var(--linha)' : r > 1 ? 'var(--color-bad)' : r < 0.25 ? 'var(--color-warn)' : 'var(--azul)';
      c.appendChild(bar); tr.appendChild(c);
      var depois = 0;
      Object.keys(g.meses).forEach(function (m) { if (m > ultimo) depois += g.meses[m]; });
      meses.forEach(function (m) { tr.appendChild(el('td', 'num', g.meses[m] ? fN(g.meses[m]) : '·')); });
      tr.appendChild(el('td', 'num', depois ? fN(depois) : '·'));
      var s = el('td');
      if (!g.ag && g.ativos) s.appendChild(el('span', 'gp-tag info', 'Sem pedidos no próprio nome'));
      else if (g.saldo <= 0 && g.ag > 0) s.appendChild(el('span', 'gp-tag bad', 'Agenda sem saldo na carteira'));
      else if (r > 1) s.appendChild(el('span', 'gp-tag bad', 'Agenda acima do saldo'));
      else if (r != null && r < 0.25 && g.ativos) s.appendChild(el('span', 'gp-tag warn', 'Pouca agenda para o saldo'));
      tr.appendChild(s);
      if (veTudo) tr.addEventListener('click', function () { $('ag-gp').value = gpSel === g.gp ? '' : g.gp; desenhar(); });
      tb.appendChild(tr);
    });
    if (!listaGp.length) { var tr0 = el('tr'); var td0 = el('td', 'gp-muted', 'Nenhum dado para este filtro.'); td0.colSpan = 7 + meses.length; tr0.appendChild(td0); tb.appendChild(tr0); }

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
      app.sb.from('agenda').select('gp, solicitante, profissional, mes, horas, horas_forecast, horas_extras, alocacoes').range(0, 49999)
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
        var gps = {}; (window.GP_app.projetos || []).forEach(function (p) { if (p.gp) gps[p.gp] = true; });
        var res = agregar(linhas, Object.keys(gps));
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
    carregar();
    if (window.GP_app.perfil.papel === 'admin') ligarAdmin();
  }
  document.addEventListener('gp:pronto', iniciar);
  iniciar(); // o login pode ter terminado antes deste arquivo carregar

  window.GP_agenda = { agregar: agregar, ligarSolicitante: ligarSolicitante };
})();
