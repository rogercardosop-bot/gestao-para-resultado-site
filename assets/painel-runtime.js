/* Runtime mínimo do painel: substitui a camada de dados do Claude.
   Fornece dash.calc / dash.data / dash.draw / dash.onData / dash.params / dash.setParams,
   recebendo os dados descriptografados pela tela de login (dash.start). */
(function () {
  'use strict';
  // Os dados só chegam depois do login (dash.start). Cada projeto já traz go-live e horas faturáveis.
  var fontes = { projetos: [], frentes: [], golive: [], horas_fat: [] };
  var iniciado = false;
  var calcs = {}, cache = {}, draws = {}, onDatas = [], params = {};
  var agendado = false;

  function invalidar() { cache = {}; }
  function data(id) {
    if (!iniciado) return { status: 'loading', data: [] };
    if (fontes[id]) {
      var rows = fontes[id];
      return { status: 'ok', data: rows, columns: rows[0] ? Object.keys(rows[0]) : [] };
    }
    var c = calcs[id];
    if (!c) return { status: 'missing', data: [] };
    if (!(id in cache)) {
      try {
        var args = c.inputs.map(function (i) { return data(i).data; });
        cache[id] = { status: 'ok', data: c.fn.apply(null, args) };
      } catch (e) {
        console.error('Erro no cálculo ' + id, e);
        cache[id] = { status: 'error', data: null, message: String(e) };
      }
    }
    return cache[id];
  }
  function visivel(el) { return !el.closest('[hidden]'); }
  function desenhar(nomes) {
    onDatas.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
    (nomes || Object.keys(draws)).forEach(function (n) {
      var fn = draws[n];
      if (!fn) return;
      document.querySelectorAll('[data-draw="' + n + '"]').forEach(function (el) {
        if (!visivel(el)) return;
        try { fn(el); } catch (e) { console.error('Erro no desenho ' + n, e); }
      });
    });
  }
  function agendar() {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(function () { agendado = false; desenhar(); });
  }

  window.dash = {
    colors: ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'],
    calc: function (id, o) { calcs[id] = o; },
    data: data,
    draw: function (nome, fn) {
      if (typeof fn === 'function') { draws[nome] = fn; return; }
      if (fn && typeof fn === 'object') { // forma {mount, update}
        var o = fn;
        draws[nome] = function (el) { el.replaceChildren(); var m = o.mount ? o.mount(el) : null; if (o.update) o.update(el, m); };
        return;
      }
      requestAnimationFrame(function () { desenhar([nome]); });
    },
    onData: function (fn) { onDatas.push(fn); },
    params: function () { return Object.assign({}, params); },
    setParams: function (p) {
      Object.keys(p).forEach(function (k) {
        if (p[k] === null || p[k] === undefined || p[k] === '') delete params[k]; else params[k] = p[k];
      });
      invalidar(); agendar();
    },
    resetParams: function () { params = {}; invalidar(); agendar(); },
    setLink: function (id) { try { history.replaceState(null, '', '#' + id); } catch (e) { /* file:// */ } },
    refresh: function () {}
  };

  window.dash.start = function (D) {
    if (iniciado) return;
    iniciado = true;
    fontes = { projetos: D.projetos || [], frentes: D.frentes || [], golive: D.projetos || [], horas_fat: D.projetos || [] };
    invalidar();
    desenhar();
    var mo = new MutationObserver(agendar);
    document.querySelectorAll('section.gp-sec').forEach(function (s) {
      mo.observe(s, { attributes: true, attributeFilter: ['hidden'] });
    });
    var largura = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth !== largura) { largura = window.innerWidth; agendar(); }
    });
  };
})();
