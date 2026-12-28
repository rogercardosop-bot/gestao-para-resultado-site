/* Alocação por projeto vinda do LG Conecta (tela Projetos). Carregada pela Gestão de acessos
   (JSON meta.tipo = 'alocacao_conecta'); aqui só é lida e mostrada na Fila de ação. */
(function () {
  'use strict';
  window.GP_aloc = null;           // { [projeto]: dados }
  window.GP_alocRef = null;        // data de referência da última carga

  // situação → cor da etiqueta
  window.GP_alocSev = {
    'OK': 'info',
    'Sem agenda futura com saldo': 'warn',
    'Agenda futura acima do saldo': 'warn',
    'Agenda futura sem saldo': 'bad',
    'Sem projeto no Conecta': 'info'
  };

  function redesenhar() {
    if (!window.dash || !dash.draw) return;
    ['fila', 'fila_n', 'aloc_aviso', 'fila_cards', 'agc'].forEach(function (n) { try { dash.draw(n); } catch (e) { /* bloco ainda não registrado */ } });
  }

  async function carregar() {
    var app = window.GP_app;
    try {
      var r = await window.GP_lerTudo(function () { return app.sb.from('alocacao_projeto').select('projeto, gp, data_ref, dados').order('projeto'); });
      if (r.error) throw r.error;
      var m = {}, ref = null;
      (r.data || []).forEach(function (l) { m[l.projeto] = l.dados || {}; if (!ref || l.data_ref > ref) ref = l.data_ref; });
      window.GP_aloc = m; window.GP_alocRef = ref;
    } catch (e) {
      window.GP_aloc = {}; window.GP_alocRef = null;
      console.warn('Alocação Conecta não carregada', e);
    }
    redesenhar();
  }

  var iniciado = false;
  function iniciar() {
    if (iniciado || !window.GP_app || !window.GP_lerTudo) return; iniciado = true;
    carregar();
  }
  document.addEventListener('gp:pronto', iniciar);
  iniciar(); // o login pode ter terminado antes deste arquivo carregar
})();
