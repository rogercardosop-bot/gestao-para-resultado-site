/* Seção Previsão: o que vai acontecer na carteira EP 2.2.
   1. Estouro previsto
      - "ritmo" (preferido): horas consumidas por dia entre as fotos guardadas a cada carga
        (snapshot_projetos). Liga sozinho quando o projeto tem 4 fotos cobrindo pelo menos 21 dias.
      - "indicativa" (enquanto não há histórico): consumo ÷ avanço, usando a média do % concluído
        efetivo e do % do prazo, só quando os dois concordam (diferença de até 25 pontos).
   2. Próximos 30/60/90 dias: términos, go-lives pendentes e valor a faturar de quem termina na janela.
   Cada pessoa vê só o que o banco libera (GP: a própria carteira). */
(function () {
  'use strict';
  var ATIVAS = ['Em planejamento', 'Em andamento', 'Homologação', 'Em encerramento', 'Paralisado'];
  var MIN_FOTOS = 4, MIN_DIAS = 21, JANELA_RITMO = 35, TOL_AVANCO = 25, LIMITE_EAC = 1.10;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function num(v) { var x = typeof v === 'number' ? v : parseFloat(v); return isFinite(x) ? x : null; }
  function fN(v) { return Math.round(v || 0).toLocaleString('pt-BR'); }
  function fH(v) { return fN(v) + ' h'; }
  function fPct(v) { return v == null || !isFinite(v) ? '—' : Math.round(v * 100).toLocaleString('pt-BR') + '%'; }
  function fBRL(v) {
    v = v || 0;
    if (Math.abs(v) >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
    if (Math.abs(v) >= 1e3) return 'R$ ' + Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil';
    return 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  }
  function dia(iso) { var t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z'); return isFinite(t) ? t / 864e5 : null; }
  function isoDe(d) { return new Date(d * 864e5).toISOString().slice(0, 10); }
  function dataBr(iso) { if (!iso) return '—'; var p = String(iso).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

  /** Previsão de um projeto. Função pura: testada fora do navegador. */
  function preverProjeto(p, fotos, base) {
    var ap = num(p.horas_apontadas) || 0, pl = num(p.horas_planejadas) || 0, saldo = num(p.saldo_horas_fat);
    var hoje = dia(base), fim = dia(p.termino), ini = dia(p.inicio);
    var r = { projeto: p.projeto, gp: p.gp, fase: p.fase, apontadas: ap, planejadas: pl, saldo: saldo, termino: p.termino || null, consumo: pl ? ap / pl : null, metodo: null };
    // 1) ritmo de consumo pelas fotos
    var fs = (fotos || []).filter(function (f) { return dia(f.data_base) <= hoje && dia(f.data_base) >= hoje - JANELA_RITMO && num(f.horas_apontadas) !== null; })
      .sort(function (a, b) { return a.data_base < b.data_base ? -1 : 1; });
    if (fs.length >= MIN_FOTOS && hoje - dia(fs[0].data_base) >= MIN_DIAS) {
      var dias = hoje - dia(fs[0].data_base);
      var ritmo = Math.max(0, (ap - num(fs[0].horas_apontadas)) / dias); // horas por dia corrido
      r.metodo = 'ritmo'; r.ritmo_semana = ritmo * 7; r.fotos = fs.length;
      var restam = fim !== null ? Math.max(0, fim - hoje) : null;
      if (restam !== null) { r.eac = ap + ritmo * restam; }
      if (saldo !== null && saldo > 0 && ritmo > 0) {
        r.data_saldo_zero = isoDe(hoje + Math.ceil(saldo / ritmo));
        if (fim !== null && hoje + saldo / ritmo < fim) r.dias_antes = Math.round(fim - (hoje + saldo / ritmo));
      } else if (saldo !== null && saldo <= 0) r.sem_saldo = true;
      if (r.eac && pl && r.eac > LIMITE_EAC * pl && ap <= pl) r.estouro_previsto = true;
      if (r.dias_antes > 0 && ap <= pl) r.estouro_previsto = true;
      return r;
    }
    // 2) indicativa: avanço = média do efetivo e do prazo, só quando os dois concordam
    var ef = num(p.pct_efetivo), pz = null;
    if (ini !== null && fim !== null && fim > ini) pz = Math.min(100, Math.max(0, (hoje - ini) / (fim - ini) * 100));
    if (ef !== null && ef > 0 && pz !== null && Math.abs(ef - pz) <= TOL_AVANCO && pl > 0 && ap > 0) {
      var av = (ef + pz) / 200;
      if (av >= 0.2) {
        r.metodo = 'indicativa'; r.avanco = av; r.efetivo = ef; r.prazo = pz;
        r.eac = ap / av;
        if (r.eac > LIMITE_EAC * pl && ap <= pl) r.estouro_previsto = true;
        return r;
      }
    }
    r.motivo = ef === null || ef === 0 ? 'avanço efetivo zerado ou vazio' : pz === null ? 'sem datas de início e término' : Math.abs(ef - pz) > TOL_AVANCO ? 'avanço e prazo discordam' : 'avanço abaixo de 20%';
    return r;
  }

  /** Janelas de 30/60/90 dias a partir da data-base. Função pura. */
  function janelas(projetos, base) {
    var hoje = dia(base);
    var J = [{ nome: 'Já vencidos', de: -1e9, ate: 0 }, { nome: 'Até 30 dias', de: 0, ate: 30 }, { nome: '31 a 60 dias', de: 30, ate: 60 }, { nome: '61 a 90 dias', de: 60, ate: 90 }];
    return J.map(function (j) {
      var dentro = function (iso) { var d = dia(iso); return d !== null && d - hoje > j.de && d - hoje <= j.ate; };
      var term = projetos.filter(function (p) { return p.fase !== 'Em encerramento' && dentro(p.termino); });
      var gl = projetos.filter(function (p) { return !String(p.status_golive || '').startsWith('Realizado') && dentro(p.data_golive); });
      return {
        nome: j.nome, terminos: term, golives: gl,
        a_faturar: term.reduce(function (s, p) { return s + (num(p.fat_pendente) || 0); }, 0),
        saldo: term.reduce(function (s, p) { return s + (num(p.saldo_horas_fat) || 0); }, 0)
      };
    });
  }

  // ---------------- tela ----------------
  var estado = { fotos: [], datas: [] };

  function filtro() { try { return window.dash && dash.params ? dash.params() : {}; } catch (e) { return {}; } }

  function desenhar() {
    var app = window.GP_app; if (!app) return;
    var base = app.dataBase; if (!base) return;
    var f = filtro();
    var ativos = (app.projetos || []).filter(function (p) {
      return ATIVAS.indexOf(p.fase) >= 0 && (num(p.horas_totais) || 0) < 999999 && (!f.gp || p.gp === f.gp) && (!f.fase || p.fase === f.fase);
    });
    var porProj = {}; estado.fotos.forEach(function (x) { (porProj[x.projeto] = porProj[x.projeto] || []).push(x); });
    var prev = ativos.map(function (p) { return preverProjeto(p, porProj[p.projeto], base); });

    // situação do histórico
    var comRitmo = prev.filter(function (r) { return r.metodo === 'ritmo'; }).length;
    var datas = estado.datas;
    var liga = datas.length ? isoDe(Math.max(dia(datas[0]) + MIN_DIAS, dia(base))) : null;
    var aviso = $('pv-aviso'); aviso.replaceChildren();
    aviso.classList.toggle('ag-aviso-ok', comRitmo > 0 && comRitmo >= prev.length / 2);
    if (comRitmo > 0 && comRitmo >= prev.length / 2) {
      aviso.appendChild(el('b', '', 'Previsão pelo ritmo de consumo. '));
      aviso.appendChild(document.createTextNode(comRitmo + ' de ' + prev.length + ' projetos são previstos pelas horas realmente consumidas entre as cargas (' + datas.length + ' fotos guardadas, de ' + dataBr(datas[0]) + ' a ' + dataBr(datas[datas.length - 1]) + '). Os demais usam a estimativa indicativa.'));
    } else {
      aviso.appendChild(el('b', '', 'Previsão indicativa. '));
      aviso.appendChild(document.createTextNode('Há ' + (datas.length === 1 ? '1 foto da carteira guardada' : datas.length + ' fotos da carteira guardadas') + ' (' + datas.map(dataBr).join(', ') + '). Até cada projeto ter ' + MIN_FOTOS + ' fotos em pelo menos ' + MIN_DIAS + ' dias, a previsão usa a média do % concluído efetivo e do % do prazo, e só para os projetos em que os dois concordam. Com as cargas em dia, a previsão pelo ritmo real de consumo liga sozinha a partir de ' + (liga ? dataBr(liga) : '—') + '.'));
    }

    // números do topo
    var est = prev.filter(function (r) { return r.estouro_previsto; });
    var horasAlem = est.reduce(function (s, r) { return s + Math.max(0, (r.eac || 0) - r.planejadas); }, 0);
    var antes = prev.filter(function (r) { return r.dias_antes > 0; });
    var J = janelas(ativos, base);
    $('pv-t-estouro').textContent = fN(est.length);
    $('pv-t-estouro-n').textContent = 'de ' + prev.filter(function (r) { return r.metodo; }).length + ' projetos com base para prever';
    $('pv-t-horas').textContent = fH(horasAlem);
    $('pv-t-saldo').textContent = comRitmo ? fN(antes.length) : '—';
    $('pv-t-saldo-n').textContent = comRitmo ? 'saldo faturável acaba antes do término (pelo ritmo)' : 'liga com o histórico, a partir de ' + (liga ? dataBr(liga) : '—');
    $('pv-t-term30').textContent = fN(J[1].terminos.length);
    $('pv-t-fat90').textContent = fBRL(J[1].a_faturar + J[2].a_faturar + J[3].a_faturar);

    // janelas
    var tb = $('pv-janelas'); tb.replaceChildren();
    J.forEach(function (j, i) {
      var tr = el('tr', i === 0 ? 'pv-vencido' : '');
      tr.appendChild(el('td', '', j.nome));
      [j.terminos.length, j.golives.length].forEach(function (v) { tr.appendChild(el('td', 'num', fN(v))); });
      tr.appendChild(el('td', 'num', fBRL(j.a_faturar)));
      var s = el('td', 'num', fN(j.saldo)); if (j.saldo < 0) s.style.color = 'var(--color-bad)'; tr.appendChild(s);
      var det = el('td'); var d = el('details'); d.appendChild(el('summary', '', 'ver projetos'));
      var lista = j.terminos.map(function (p) { return '• ' + p.projeto + ' — ' + p.gp + ' — término ' + dataBr(p.termino) + (num(p.fat_pendente) ? ' — a faturar ' + fBRL(num(p.fat_pendente)) : ''); })
        .concat(j.golives.map(function (p) { return '◆ go-live ' + dataBr(p.data_golive) + ' — ' + p.projeto + ' — ' + p.gp; }));
      var pre = el('p', 'gp-muted', lista.length ? lista.join('\n') : 'Nenhum projeto nesta janela.'); pre.style.whiteSpace = 'pre-line'; pre.style.margin = '6px 0 0';
      d.appendChild(pre); det.appendChild(d); tr.appendChild(det);
      tb.appendChild(tr);
    });

    // projetos com previsão
    var lista = prev.filter(function (r) { return r.metodo; })
      .sort(function (a, b) { return (b.estouro_previsto ? 1 : 0) - (a.estouro_previsto ? 1 : 0) || ((b.eac || 0) / (b.planejadas || 1)) - ((a.eac || 0) / (a.planejadas || 1)); });
    var pb = $('pv-projetos'); pb.replaceChildren();
    lista.forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', 'ag-nome', r.projeto)); tr.appendChild(el('td', 'gp-muted', r.gp)); tr.appendChild(el('td', '', r.fase));
      tr.appendChild(el('td', 'num', fPct(r.consumo)));
      var proj = r.eac && r.planejadas ? r.eac / r.planejadas : null;
      var c = el('td', 'num', fPct(proj)); if (r.estouro_previsto) { c.style.color = 'var(--color-bad)'; c.style.fontWeight = '700'; } tr.appendChild(c);
      tr.appendChild(el('td', 'num', r.eac ? fN(r.eac - r.planejadas) : '—'));
      tr.appendChild(el('td', 'num', r.metodo === 'ritmo' ? fN(r.ritmo_semana) + ' h/sem' : fPct(r.avanco)));
      tr.appendChild(el('td', '', r.metodo === 'ritmo' ? (r.sem_saldo ? 'já sem saldo' : r.data_saldo_zero ? dataBr(r.data_saldo_zero) + (r.dias_antes ? ' (' + r.dias_antes + ' dias antes do término)' : '') : '—') : '—'));
      tr.appendChild(el('td', '', dataBr(r.termino)));
      var m = el('td'); m.appendChild(el('span', 'gp-tag ' + (r.metodo === 'ritmo' ? 'info' : 'warn'), r.metodo === 'ritmo' ? 'Ritmo (' + r.fotos + ' fotos)' : 'Indicativa')); tr.appendChild(m);
      pb.appendChild(tr);
    });
    if (!lista.length) { var tr0 = el('tr'); var td0 = el('td', 'gp-muted', 'Nenhum projeto do filtro tem base para previsão.'); td0.colSpan = 10; tr0.appendChild(td0); pb.appendChild(tr0); }
    var sem = prev.filter(function (r) { return !r.metodo; });
    var motivos = {}; sem.forEach(function (r) { motivos[r.motivo] = (motivos[r.motivo] || 0) + 1; });
    $('pv-sem-base').textContent = sem.length ? sem.length + ' projetos sem base para prever: ' + Object.keys(motivos).map(function (k) { return motivos[k] + ' com ' + k; }).join('; ') + '. Eles entram na previsão pelo ritmo assim que houver histórico.' : 'Todos os projetos do filtro têm previsão.';
  }

  async function carregar() {
    var app = window.GP_app; if (!app) return;
    var r = await window.GP_lerTudo(function () { return app.sb.from('snapshot_projetos').select('data_base, projeto, gp, horas_apontadas, saldo_horas_fat').order('data_base').order('projeto'); });
    estado.fotos = r.data || [];
    var ds = {}; estado.fotos.forEach(function (x) { ds[x.data_base] = true; }); estado.datas = Object.keys(ds).sort();
    desenhar();
  }

  var iniciado = false;
  function iniciar() {
    if (iniciado || !window.GP_app) return; iniciado = true;
    if (window.dash && dash.onData) dash.onData(function () { desenhar(); });
    carregar();
  }
  document.addEventListener('gp:pronto', iniciar);
  iniciar();

  window.GP_previsao = { preverProjeto: preverProjeto, janelas: janelas };
})();
