/* Tendência desde a última carga: compara cada projeto com a foto da carga anterior
   (tabela snapshot_projetos, gravada a cada carga). Usado nos cartões da Fila de ação. */
(function () {
  'use strict';
  window.GP_tend = null;   // { base, ref, dias, map: { projeto: foto anterior } }

  async function carregar() {
    var app = window.GP_app;
    try {
      var r = await window.GP_lerTudo(function () {
        return app.sb.from('snapshot_projetos').select('data_base, projeto, fase, horas_apontadas, saldo_horas_fat, pct_consumo, fat_pendente, termino').order('data_base').order('projeto');
      });
      if (r.error) throw r.error;
      var fotos = r.data || [], base = app.dataBase || null;
      var datas = Array.from(new Set(fotos.map(function (f) { return f.data_base; }))).sort();
      var ref = datas.filter(function (d) { return !base || d < base; }).pop() || null;
      var map = {};
      if (ref) fotos.forEach(function (f) { if (f.data_base === ref) map[f.projeto] = f; });
      var dias = ref && base ? Math.round((Date.parse(base) - Date.parse(ref)) / 86400000) : null;
      window.GP_tend = { base: base, ref: ref, dias: dias, map: map };
    } catch (e) {
      console.warn('Tendência não carregada', e);
      window.GP_tend = { base: null, ref: null, dias: null, map: {}, erro: true };
    }
    if (window.dash && dash.draw) { try { dash.draw('fila_cards'); dash.draw('fila'); } catch (e) { /* bloco ainda não registrado */ } }
  }

  var iniciado = false;
  function iniciar() { if (iniciado || !window.GP_app || !window.GP_lerTudo) return; iniciado = true; carregar(); }
  document.addEventListener('gp:pronto', iniciar);
  iniciar();
})();
