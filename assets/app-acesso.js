/* Login, perfis e gestão de acessos do painel (Supabase).
   A chave abaixo é a chave pública do projeto: ela só permite o que as regras do banco (RLS) liberam. */
(function () {
  'use strict';
  var SUPABASE_URL = 'https://jydigvdknvctweognlqv.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_6GgoY9tIk1rO1q__3_uF9g_bfg66FiT';
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
  var PAPEL_NOME = { admin: 'Administrador', lideranca: 'Liderança', gp: 'GP' };
  function hojeBR() { return new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); }
  /** Dias úteis (seg–sex) depois de `de` até `ate`, inclusive. */
  function diasUteis(de, ate) {
    var d = new Date(de + 'T12:00:00Z'), f = new Date(ate + 'T12:00:00Z'), n = 0;
    while (d < f) { d.setUTCDate(d.getUTCDate() + 1); var w = d.getUTCDay(); if (w !== 0 && w !== 6) n++; }
    return n;
  }
  /** Lê todas as linhas em páginas de 1.000 (o Supabase corta respostas grandes sem avisar). */
  async function lerTudo(consulta) {
    var tudo = [], de = 0, PAG = 1000;
    while (true) {
      var r = await consulta().range(de, de + PAG - 1);
      if (r.error) return { data: null, error: r.error };
      tudo = tudo.concat(r.data || []);
      if (!r.data || r.data.length < PAG) return { data: tudo, error: null };
      de += PAG;
    }
  }
  window.GP_lerTudo = lerTudo;
  var perfil = null, dadosCarteira = null;

  function $(id) { return document.getElementById(id); }
  function mostrarTela(id) {
    ['login-form', 'senha-form', 'sem-acesso'].forEach(function (t) { $(t).hidden = t !== id; });
    $('login').hidden = !id;
    $('dash-root').hidden = !!id;
  }
  function msg(el, texto, tipo) { el.textContent = texto || ''; el.className = el.className.replace(/\b(ok|erro)\b/g, '').trim() + (tipo ? ' ' + tipo : ''); }
  function dataBr(s) { if (!s) return '—'; var d = String(s).slice(0, 10).split('-'); return d[2] + '/' + d[1] + '/' + d[0]; }
  function dataHoraBr(s) {
    if (!s) return '—';
    try { return new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return s; }
  }
  async function erroDaFuncao(error) {
    try { var j = await error.context.json(); return j.erro || j.message || error.message; } catch (e) { return error.message || 'Erro inesperado'; }
  }

  // ---------- Login ----------
  $('login-mostrar').addEventListener('click', function () {
    var ver = $('login-senha').type === 'password';
    $('login-senha').type = ver ? 'text' : 'password';
    this.textContent = ver ? 'Ocultar' : 'Mostrar';
    this.setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha');
  });
  $('login-esqueci').addEventListener('click', function () { $('login-info').hidden = false; });
  $('login-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var btn = $('login-btn'); btn.disabled = true; btn.textContent = 'Entrando…'; msg($('login-erro'), '');
    var r = await sb.auth.signInWithPassword({ email: $('login-email').value.trim().toLowerCase(), password: $('login-senha').value });
    btn.disabled = false; btn.textContent = 'Entrar';
    if (r.error) {
      var m = /banned|ban/i.test(r.error.message) ? 'Seu acesso está bloqueado. Fale com o administrador.' : 'E-mail ou senha incorretos.';
      msg($('login-erro'), m); return;
    }
    $('login-senha').value = '';
    entrar();
  });
  $('sem-acesso-sair').addEventListener('click', sair);
  $('app-sair').addEventListener('click', sair);
  async function sair() { await sb.auth.signOut(); location.href = location.pathname; }

  // ---------- Link de acesso (criar / trocar senha) ----------
  $('senha-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var a = $('senha-nova').value, b = $('senha-conf').value;
    if (a.length < 10) { msg($('senha-erro'), 'A senha precisa ter pelo menos 10 caracteres.'); return; }
    if (a !== b) { msg($('senha-erro'), 'As duas senhas não são iguais.'); return; }
    var btn = $('senha-btn'); btn.disabled = true;
    var r = await sb.auth.updateUser({ password: a });
    btn.disabled = false;
    if (r.error) { msg($('senha-erro'), /weak|short|pwned/i.test(r.error.message) ? 'Senha fraca: use letras, números e símbolos.' : 'Não foi possível salvar a senha. Peça um novo link ao administrador.'); return; }
    $('senha-nova').value = ''; $('senha-conf').value = '';
    await sb.rpc('registrar_acesso', { p_evento: 'senha_definida', p_detalhe: 'Senha criada pelo link de acesso' });
    history.replaceState(null, '', location.pathname);
    entrar();
  });

  // ---------- Entrada no painel ----------
  async function entrar() {
    var p = await sb.rpc('meu_perfil');
    if (p.error || !p.data || !p.data.length) { mostrarTela('sem-acesso'); return; }
    perfil = p.data[0];
    var res = await Promise.all([
      sb.from('cargas').select('data_base, projetos, frentes, verificacoes, quando, carregado_por').order('quando', { ascending: false }).limit(1),
      lerTudo(function () { return sb.from('projetos').select('dados').order('projeto'); }),
      lerTudo(function () { return sb.from('frentes').select('dados').order('id'); })
    ]);
    var carga = res[0].data && res[0].data[0];
    var projetos = (res[1].data || []).map(function (r) { return r.dados; });
    var frentes = (res[2].data || []).map(function (r) { return r.dados; });
    dadosCarteira = { projetos: projetos };
    var D = {
      meta: { data_base: carga ? carga.data_base : null, total_projetos: projetos.length, total_frentes: frentes.length },
      validacao: { ok: !!carga, checks: carga && carga.verificacoes ? carga.verificacoes : [] },
      projetos: projetos, frentes: frentes
    };
    mostrarTela(null);
    $('st-nome').textContent = perfil.nome;
    $('st-user').textContent = PAPEL_NOME[perfil.papel] || perfil.papel;
    $('st-avatar').textContent = String(perfil.nome || perfil.email || '?').trim().split(/\s+/).filter(Boolean).map(function (p, i, a) { return i === 0 || i === a.length - 1 ? p[0] : ''; }).join('').toUpperCase().slice(0, 2);
    $('st-escopo').textContent = perfil.papel === 'gp' ? '· sua carteira (' + perfil.gp_nome + ')' : '· carteira completa';
    $('st-base').textContent = carga
      ? 'Data-base ' + dataBr(carga.data_base) + ' · ' + projetos.length + ' projetos e ' + frentes.length + ' frentes'
      : 'Nenhum dado carregado ainda';
    // idade do dado: conta dias úteis entre a data-base e hoje (fuso de Brasília)
    var idade = carga ? diasUteis(carga.data_base, hojeBR()) : null;
    var velho = idade !== null && idade > 2;
    $('st-val').className = !carga || velho ? 'app-bad' : 'app-ok';
    $('st-val').textContent = !carga ? (perfil.papel === 'admin' ? 'Carregue o JSON do dia em Gestão de acessos' : 'Aguardando a primeira carga de dados')
      : velho ? 'Dados de ' + idade + ' dias úteis atrás: a carga do dia não foi feita'
      : 'Dados conferidos' + (idade === 0 ? ' · de hoje' : idade === 1 ? ' · de 1 dia útil atrás' : ' · de ' + idade + ' dias úteis atrás');
    var faixa = $('aviso-dado-velho');
    if (faixa) { faixa.hidden = !velho; if (velho) faixa.textContent = 'Atenção: os números são de ' + dataBr(carga.data_base) + ' (' + idade + ' dias úteis atrás). ' + (perfil.papel === 'admin' ? 'Faça a carga do dia em Gestão de acessos.' : 'Avise o administrador do painel.'); }
    if (perfil.papel === 'admin') $('tab-acessos').hidden = false;
    window.dash.start(D);
    window.GP_app = { sb: sb, perfil: perfil, projetos: projetos, dataBase: carga ? carga.data_base : null };
    document.dispatchEvent(new CustomEvent('gp:pronto'));
    sb.rpc('registrar_acesso', { p_evento: 'abriu_painel', p_detalhe: PAPEL_NOME[perfil.papel] });
    if (perfil.papel === 'admin') {
      var aba = document.querySelector('.gp-tab[data-tab="acessos"]');
      aba.addEventListener('click', carregarAdmin);
      if (!carga && window.GP_showTab) { window.GP_showTab('acessos'); carregarAdmin(); }
    }
  }

  // ---------- Administração ----------
  var usuarios = [];
  async function carregarAdmin() {
    if (!perfil || perfil.papel !== 'admin') return;
    var desde = new Date(Date.now() - 7 * 864e5).toISOString();
    var r = await Promise.all([
      sb.from('autorizados').select('*').order('nome'),
      sb.from('acessos').select('quando, email, evento, detalhe').order('quando', { ascending: false }).limit(200),
      sb.from('acessos').select('id', { count: 'exact', head: true }).eq('evento', 'abriu_painel').gte('quando', desde),
      sb.from('cargas').select('data_base, quando, carregado_por, projetos, frentes').order('quando', { ascending: false }).limit(1)
    ]);
    usuarios = r[0].data || [];
    $('ac-ativos').textContent = usuarios.filter(function (u) { return u.ativo && u.user_id; }).length;
    $('ac-aguardando').textContent = usuarios.filter(function (u) { return u.ativo && !u.user_id; }).length;
    $('ac-bloqueados').textContent = usuarios.filter(function (u) { return !u.ativo; }).length;
    $('ac-7d').textContent = r[2].count == null ? '—' : r[2].count;
    var c = r[3].data && r[3].data[0];
    $('ac-carga').textContent = c ? dataBr(c.data_base) : 'nenhuma';
    $('ac-carga-n').textContent = c ? 'carregada em ' + dataHoraBr(c.quando) + ' · ' + c.projetos + ' projetos' : 'carregue o JSON do dia ao lado';
    desenharUsuarios();
    desenharLog(r[1].data || []);
    preencherGps();
  }

  function td(tr, conteudo) { var c = document.createElement('td'); if (conteudo instanceof Node) c.appendChild(conteudo); else c.textContent = conteudo == null ? '—' : conteudo; tr.appendChild(c); return c; }
  function botao(texto, fn, perigo) { var b = document.createElement('button'); b.type = 'button'; b.textContent = texto; if (perigo) b.className = 'perigo'; b.addEventListener('click', fn); return b; }

  function desenharUsuarios() {
    var tb = $('ac-usuarios'); tb.replaceChildren();
    if (!usuarios.length) { var tr = document.createElement('tr'); var c = td(tr, 'Nenhum usuário.'); c.colSpan = 7; tb.appendChild(tr); return; }
    usuarios.forEach(function (u) {
      var tr = document.createElement('tr');
      td(tr, u.nome); td(tr, u.email); td(tr, PAPEL_NOME[u.papel] || u.papel); td(tr, u.papel === 'gp' ? u.gp_nome : 'Toda a carteira');
      var sit = document.createElement('span');
      if (!u.ativo) { sit.className = 'ac-sit bloqueado'; sit.textContent = 'Bloqueado'; }
      else if (!u.user_id) { sit.className = 'ac-sit aguardando'; sit.textContent = 'Aguardando 1º acesso'; }
      else { sit.className = 'ac-sit ativo'; sit.textContent = 'Ativo'; }
      td(tr, sit);
      td(tr, u.ultimo_acesso ? dataHoraBr(u.ultimo_acesso) : 'nunca');
      var ac = document.createElement('div'); ac.className = 'ac-acoes';
      ac.appendChild(botao('Editar', function () { editar(u); }));
      if (u.ativo) ac.appendChild(botao(u.user_id ? 'Link de nova senha' : 'Link de 1º acesso', function () { gerarLink(u); }));
      if (u.email !== perfil.email) {
        ac.appendChild(botao(u.ativo ? 'Bloquear' : 'Reativar', function () { alternar(u); }, u.ativo));
        ac.appendChild(botao('Remover', function () { remover(u); }, true));
      }
      td(tr, ac);
      tb.appendChild(tr);
    });
  }

  function desenharLog(linhas) {
    var nomes = {};
    usuarios.forEach(function (u) { nomes[u.email] = u.nome; });
    var EV = { abriu_painel: 'Abriu o painel', exportacao: 'Exportou para Excel', carga_alocacao: 'Carregou agenda do Conecta', senha_definida: 'Criou a senha', carga_dados: 'Carregou dados', usuario_criado: 'Liberou usuário',
      usuario_alterado: 'Alterou usuário', usuario_removido: 'Removeu usuário', link_gerado: 'Gerou link de acesso', primeiro_acesso: 'Primeiro acesso' };
    var tb = $('ac-log'); tb.replaceChildren();
    if (!linhas.length) { var tr0 = document.createElement('tr'); var c = td(tr0, 'Sem eventos ainda.'); c.colSpan = 4; tb.appendChild(tr0); return; }
    linhas.forEach(function (l) {
      var tr = document.createElement('tr');
      td(tr, dataHoraBr(l.quando)); td(tr, nomes[l.email] || l.email); td(tr, EV[l.evento] || l.evento); td(tr, l.detalhe);
      tb.appendChild(tr);
    });
  }

  function preencherGps() {
    var sel = $('ac-gp'), atual = sel.value;
    var gps = {};
    (dadosCarteira && dadosCarteira.projetos || []).forEach(function (p) { if (p.gp) gps[p.gp] = true; });
    usuarios.forEach(function (u) { if (u.gp_nome) gps[u.gp_nome] = true; });
    var lista = Object.keys(gps).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
    sel.replaceChildren(new Option('Escolha o GP…', ''));
    lista.forEach(function (g) { sel.appendChild(new Option(g, g)); });
    sel.value = atual || '';
    atualizarGpVisivel();
  }
  function atualizarGpVisivel() { $('ac-gp-wrap').hidden = $('ac-papel').value !== 'gp'; }
  $('ac-papel').addEventListener('change', atualizarGpVisivel);

  function limparForm() {
    $('ac-form').reset(); $('ac-email').disabled = false; $('ac-ativo').checked = true;
    $('ac-form-titulo').textContent = 'Adicionar usuário'; $('ac-cancelar').hidden = true; atualizarGpVisivel();
  }
  function editar(u) {
    $('ac-nome').value = u.nome; $('ac-email').value = u.email; $('ac-email').disabled = true;
    $('ac-papel').value = u.papel; $('ac-gp').value = u.gp_nome || ''; $('ac-ativo').checked = u.ativo;
    $('ac-form-titulo').textContent = 'Editar ' + u.nome; $('ac-cancelar').hidden = false; atualizarGpVisivel();
    msg($('ac-form-msg'), ''); $('card_usuario_form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('ac-cancelar').addEventListener('click', function () { limparForm(); msg($('ac-form-msg'), ''); });

  async function chamar(corpo) {
    var r = await sb.functions.invoke('admin-usuarios', { body: corpo });
    if (r.error) return { erro: await erroDaFuncao(r.error) };
    return r.data;
  }
  $('ac-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var corpo = { acao: 'salvar', email: $('ac-email').value.trim().toLowerCase(), nome: $('ac-nome').value.trim(),
      papel: $('ac-papel').value, gp_nome: $('ac-papel').value === 'gp' ? $('ac-gp').value : null, ativo: $('ac-ativo').checked };
    $('ac-salvar').disabled = true;
    var r = await chamar(corpo);
    $('ac-salvar').disabled = false;
    if (r.erro) { msg($('ac-form-msg'), r.erro, 'erro'); return; }
    msg($('ac-form-msg'), 'Salvo. ' + (corpo.ativo ? 'Agora gere o link de acesso na tabela e envie à pessoa.' : 'Acesso bloqueado.'), 'ok');
    limparForm(); carregarAdmin();
  });

  async function gerarLink(u) {
    var r = await chamar({ acao: 'gerar_link', email: u.email });
    if (r.erro) { alert(r.erro); return; }
    var url = location.origin + location.pathname + '?acesso=' + encodeURIComponent(r.token_hash) + '&tipo=' + r.tipo;
    $('ac-link-titulo').textContent = (r.tipo === 'invite' ? 'Link de primeiro acesso de ' : 'Link de nova senha de ') + u.nome;
    $('ac-link-url').value = url; $('ac-link').hidden = false;
    $('ac-link').scrollIntoView({ behavior: 'smooth', block: 'center' });
    carregarAdmin();
  }
  $('ac-link-copiar').addEventListener('click', async function () {
    var campo = $('ac-link-url'); campo.select();
    try { await navigator.clipboard.writeText(campo.value); this.textContent = 'Copiado!'; } catch (e) { document.execCommand('copy'); this.textContent = 'Copiado!'; }
    var b = this; setTimeout(function () { b.textContent = 'Copiar link'; }, 2000);
  });
  async function alternar(u) {
    if (u.ativo && !confirm('Bloquear o acesso de ' + u.nome + '? A pessoa sai do painel na hora.')) return;
    var r = await chamar({ acao: 'salvar', email: u.email, nome: u.nome, papel: u.papel, gp_nome: u.gp_nome, ativo: !u.ativo });
    if (r.erro) { alert(r.erro); return; }
    carregarAdmin();
  }
  async function remover(u) {
    if (!confirm('Remover ' + u.nome + ' do painel? A conta e a senha dela são apagadas. O registro de acessos continua.')) return;
    var r = await chamar({ acao: 'remover', email: u.email });
    if (r.erro) { alert(r.erro); return; }
    carregarAdmin();
  }

  // ---------- Carga do JSON do dia ----------
  var cargaPronta = null, agendaPronta = null, alocPronta = null;
  var CAMPOS_P = ['id', 'projeto', 'fase', 'gp', 'horas_planejadas', 'horas_apontadas', 'pct_consumo', 'apontadas_fat', 'apontadas_nfat', 'data_golive', 'status_golive'];
  var CAMPOS_F = ['id', 'frente', 'projeto', 'fase_frente', 'horas_planejadas', 'horas_apontadas', 'pct_consumo', 'saldo_horas_fat'];
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }

  $('ac-arquivos').addEventListener('change', async function (ev) {
    cargaPronta = null; $('ac-publicar').disabled = true; msg($('ac-carga-msg'), '');
    var ul = $('ac-checks'); ul.replaceChildren();
    var add = function (t, ok) { var li = document.createElement('li'); li.className = ok ? 'ok' : 'erro'; li.textContent = t; ul.appendChild(li); };
    var partes = [], partesAgenda = [], partesAloc = [], erros = 0; agendaPronta = null; alocPronta = null;
    for (var i = 0; i < ev.target.files.length; i++) {
      var f = ev.target.files[i];
      try {
        var j = JSON.parse(await f.text());
        if (j.meta && j.meta.tipo === 'agenda') { partesAgenda.push(j); continue; }
        if (j.meta && j.meta.tipo === 'alocacao_conecta') { partesAloc.push(j); continue; }
        if (!j.meta || !j.projetos) throw new Error('sem meta/projetos'); partes.push(j);
      }
      catch (e) { add(f.name + ': não é um JSON válido do painel', false); erros++; }
    }
    if (partesAloc.length) alocPronta = conferirAlocacao(partesAloc, ul);
    if (!partes.length) {
      if (alocPronta) { $('ac-publicar').disabled = false; msg($('ac-carga-msg'), 'Só a agenda do Conecta será publicada (a carteira atual não muda).', 'ok'); }
      return;
    }
    var base = partes.map(function (p) { return p.meta.data_base; }).sort().pop();
    var doDia = partes.filter(function (p) { return p.meta.data_base === base; });
    var total = doDia[0].meta.total_partes, nums = doDia.map(function (p) { return p.meta.parte; }).sort(function (a, b) { return a - b; });
    var esperado = []; for (var k = 1; k <= total; k++) esperado.push(k);
    var completo = nums.length === total && nums.join() === esperado.join();
    add('Data-base ' + dataBr(base) + ': partes ' + nums.join(', ') + ' de ' + total, completo); if (!completo) erros++;
    var meta = doDia[0].meta, P = [], F = [];
    doDia.forEach(function (p) { P = P.concat(p.projetos || []); F = F.concat(p.frentes || []); });
    var okP = P.length === meta.total_projetos; add(P.length + ' projetos (o JSON informa ' + meta.total_projetos + ')', okP); if (!okP) erros++;
    var okF = F.length === meta.total_frentes; add(F.length + ' frentes (o JSON informa ' + meta.total_frentes + ')', okF); if (!okF) erros++;
    var nomes = {}, dup = 0; P.forEach(function (p) { if (nomes[p.projeto]) dup++; nomes[p.projeto] = true; });
    add(dup ? dup + ' projetos repetidos' : 'Nenhum projeto repetido', !dup); if (dup) erros++;
    var orf = F.filter(function (f) { return !nomes[f.projeto]; }).length;
    add(orf ? orf + ' frentes sem projeto correspondente' : 'Todas as frentes pertencem a um projeto', !orf); if (orf) erros++;
    var falt = P.filter(function (p) { return CAMPOS_P.some(function (c) { return !(c in p); }); }).length + F.filter(function (f) { return CAMPOS_F.some(function (c) { return !(c in f); }); }).length;
    add(falt ? falt + ' registros com campos faltando' : 'Todos os campos presentes', !falt); if (falt) erros++;
    var soma = P.filter(function (p) { return Math.abs(num(p.apontadas_fat) + num(p.apontadas_nfat) - num(p.horas_apontadas)) > 1; }).length;
    add(soma ? soma + ' projetos com faturáveis + não faturáveis ≠ apontadas' : 'Horas faturáveis + não faturáveis batem com o apontado', !soma); if (soma) erros++;
    var texto = P.filter(function (p) { return ['horas_planejadas', 'horas_apontadas', 'pct_consumo'].some(function (c) { return typeof p[c] === 'string'; }); }).length;
    add(texto ? texto + ' projetos com números vindos como texto' : 'Números no formato correto', !texto); if (texto) erros++;
    var somaPlan = P.reduce(function (s, p) { return s + num(p.horas_planejadas); }, 0);
    var somaApont = P.reduce(function (s, p) { return s + num(p.horas_apontadas); }, 0);
    var antes = P.length; P = P.filter(function (p) { return num(p.horas_totais) < 999999; });
    if (antes !== P.length) add((antes - P.length) + ' projetos internos removidos', true);
    if (erros) { msg($('ac-carga-msg'), 'Corrija os itens marcados com ✗ antes de publicar.', 'erro'); return; }
    var conf = conferir(antes, somaPlan, somaApont, add);
    if (!conf) { msg($('ac-carga-msg'), 'Preencha os totais do relatório do Salesforce (ou marque “Publicar sem conferência”) e selecione os arquivos de novo.', 'erro'); return; }
    if (conf.erro) { msg($('ac-carga-msg'), 'Os totais do JSON não batem com o relatório do Salesforce. Gere o JSON de novo antes de publicar.', 'erro'); return; }
    if (partesAgenda.length) agendaPronta = conferirAgenda(partesAgenda, P, base, ul);
    var verificacoes = Array.prototype.map.call(ul.children, function (li) { return li.textContent; });
    cargaPronta = { meta: { data_base: base, total_projetos: P.length, total_frentes: F.length, gerado_em: meta.gerado_em }, verificacoes: verificacoes, conferencia: conf.registro, projetos: P, frentes: F };
    $('ac-publicar').disabled = false;
    msg($('ac-carga-msg'), 'Tudo certo. Publicar substitui a carteira atual pela de ' + dataBr(base) + '.', 'ok');
  });
  /** Compara o JSON com os totais digitados do relatório do Salesforce (tolerância 0,5%). */
  function conferir(nProj, plan, apont, add) {
    if ($('cf-pular').checked) {
      add('Publicação SEM conferência com o Salesforce (registrado)', true);
      return { registro: { conferido: false, motivo: 'pulada pelo administrador', json: { projetos: nProj, planejadas: plan, apontadas: apont } } };
    }
    var v = function (id) { var x = parseFloat(String($(id).value).replace(',', '.')); return isFinite(x) ? x : null; };
    var sp = v('cf-projetos'), sh = v('cf-planejadas'), sa = v('cf-apontadas');
    if (sp === null || sh === null || sa === null) return null;
    var dif = function (a, b) { return b ? Math.abs(a - b) / b : (a ? 1 : 0); };
    var ok1 = nProj === sp, ok2 = dif(plan, sh) <= 0.005, ok3 = dif(apont, sa) <= 0.005;
    var fmt = function (x) { return Math.round(x).toLocaleString('pt-BR'); };
    add('Salesforce: ' + fmt(sp) + ' projetos; JSON: ' + fmt(nProj), ok1);
    add('Σ planejadas: Salesforce ' + fmt(sh) + ' h, JSON ' + fmt(plan) + ' h (' + (dif(plan, sh) * 100).toFixed(2).replace('.', ',') + '%)', ok2);
    add('Σ apontadas: Salesforce ' + fmt(sa) + ' h, JSON ' + fmt(apont) + ' h (' + (dif(apont, sa) * 100).toFixed(2).replace('.', ',') + '%)', ok3);
    return { erro: !(ok1 && ok2 && ok3), registro: { conferido: true, salesforce: { projetos: sp, planejadas: sh, apontadas: sa }, json: { projetos: nProj, planejadas: plan, apontadas: apont } } };
  }
  // refaz a conferência enquanto a pessoa digita os totais (não no clique de Publicar, para não cancelar o clique)
  var refazer = null;
  function reconferir() { var f = $('ac-arquivos'); if (f.files && f.files.length) f.dispatchEvent(new Event('change')); }
  ['cf-projetos', 'cf-planejadas', 'cf-apontadas'].forEach(function (id) { $(id).addEventListener('input', function () { clearTimeout(refazer); refazer = setTimeout(reconferir, 500); }); });
  $('cf-pular').addEventListener('change', reconferir);

  /** Alocação por projeto lida da tela Projetos do LG Conecta (meta.tipo 'alocacao_conecta'). Não bloqueia a carteira. */
  function conferirAlocacao(partes, ul) {
    var add = function (t, tipo) { var li = document.createElement('li'); li.className = tipo; li.textContent = 'Conecta: ' + t; ul.appendChild(li); };
    var j = partes.sort(function (a, b) { return String(b.meta.data_ref).localeCompare(String(a.meta.data_ref)); })[0];
    var P = Array.isArray(j.projetos) ? j.projetos : [];
    var ruins = P.filter(function (p) { return !p.projeto || typeof p.horas_futuras !== 'number' || p.horas_futuras < 0 || typeof p.horas_agenda !== 'number'; }).length;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(j.meta.data_ref || ''))) { add('arquivo sem data de referência; não será publicado.', 'aviso'); return null; }
    if (!P.length || ruins) { add((ruins || 'nenhum') + ' projeto(s) com dados inválidos; não será publicado.', 'aviso'); return null; }
    var lig = P.filter(function (p) { return (p.projetos_conecta || []).length; });
    var fut = P.reduce(function (s, p) { return s + p.horas_futuras; }, 0);
    add('agenda de ' + dataBr(j.meta.data_ref) + ': ' + lig.length + ' de ' + P.length + ' projetos encontrados no Conecta, ' + Math.round(fut).toLocaleString('pt-BR') + ' h agendadas daqui para frente. Substitui a agenda do Conecta atual.', 'ok');
    return j;
  }
  /** Agenda por projeto vinda do Slack (docs/prompt_slack_agenda.md). Problemas aqui não bloqueiam a carteira: só a agenda deixa de ser publicada. */
  function conferirAgenda(partes, P, baseCarteira, ul) {
    var add = function (t, tipo) { var li = document.createElement('li'); li.className = tipo; li.textContent = 'Agenda: ' + t; ul.appendChild(li); };
    var base = partes.map(function (p) { return p.meta.data_base; }).sort().pop();
    var doDia = partes.filter(function (p) { return p.meta.data_base === base; });
    var m = doDia[0].meta;
    if (m.status && m.status !== 'ok') { add('o Slack respondeu “' + m.status + '”' + (m.motivo ? ' — ' + m.motivo : '') + '. A agenda atual continua no painel.', 'aviso'); return null; }
    var nums = doDia.map(function (p) { return p.meta.parte; }).sort(function (a, b) { return a - b; });
    var esperado = []; for (var k = 1; k <= (m.total_partes || 1); k++) esperado.push(k);
    if (nums.join() !== esperado.join()) { add('partes ' + nums.join(', ') + ' de ' + m.total_partes + ' — faltam partes; a agenda não será publicada.', 'aviso'); return null; }
    if (base !== baseCarteira) { add('data-base ' + dataBr(base) + ' diferente da carteira (' + dataBr(baseCarteira) + '); a agenda não será publicada.', 'aviso'); return null; }
    var L = []; doDia.forEach(function (p) { L = L.concat(p.agenda || []); });
    var horasTot = L.reduce(function (s, x) { return s + num(x.horas); }, 0);
    if (L.length !== m.total_linhas || Math.abs(horasTot - num(m.total_horas)) > 0.5) { add(L.length + ' linhas e ' + Math.round(horasTot) + ' h, mas o JSON informa ' + m.total_linhas + ' linhas e ' + Math.round(num(m.total_horas)) + ' h; a agenda não será publicada.', 'aviso'); return null; }
    var porNome = {}, porCod = {};
    P.forEach(function (p) { porNome[p.projeto] = p; var c = String(p.projeto).match(/(?:^|[^\d])(\d{7,8})(?!\d)/); if (c) porCod[c[1]] = p; });
    var fora = 0, ruins = 0, linhas = [];
    L.forEach(function (x) {
      var pr = porNome[x.projeto] || porCod[String(x.codigo_projeto || '')];
      if (!pr) { fora++; return; }
      if (typeof x.horas !== 'number' || x.horas < 0 || x.horas > 744 || !/^\d{4}-\d{2}-01$/.test(x.mes || '') || !x.profissional) { ruins++; return; }
      linhas.push({ gp: pr.gp, solicitante: '(Slack · ' + ((m.fonte && m.fonte.sistema) || 'agenda') + ')', profissional: x.profissional, mes: x.mes, projeto: pr.projeto, origem: 'projeto',
        horas: x.horas, horas_forecast: 0, horas_extras: num(x.horas_extras), alocacoes: num(x.alocacoes) });
    });
    if (ruins) { add(ruins + ' linhas com horas, mês ou profissional inválidos; a agenda não será publicada.', 'aviso'); return null; }
    if (!linhas.length) { add('nenhuma linha ligada a projeto da carteira; a agenda não será publicada.', 'aviso'); return null; }
    var projs = {}; linhas.forEach(function (x) { projs[x.projeto] = true; });
    add(linhas.length + ' linhas, ' + Math.round(horasTot).toLocaleString('pt-BR') + ' h em ' + Object.keys(projs).length + ' projetos (fonte: ' + ((m.fonte && m.fonte.sistema) || '—') + ')' + (fora ? '; ' + fora + ' linhas de projetos fora da carteira ignoradas' : '') + '. Substitui a agenda atual.', 'ok');
    return { data_ref: base, arquivo: 'Slack ' + base, linhas_arquivo: m.alocacoes_somadas || L.length, linhas: linhas,
      verificacoes: ['Agenda por projeto do Slack (' + ((m.fonte && m.fonte.tabelas) || '') + '), ' + linhas.length + ' linhas'] };
  }

  $('ac-publicar').addEventListener('click', async function () {
    if (!cargaPronta && !alocPronta) return;
    this.disabled = true; msg($('ac-carga-msg'), 'Publicando…');
    if (!cargaPronta) {
      var so = await sb.rpc('carregar_alocacao', { p: alocPronta });
      if (so.error) { this.disabled = false; msg($('ac-carga-msg'), 'Falhou: ' + so.error.message, 'erro'); return; }
      msg($('ac-carga-msg'), 'Agenda do Conecta publicada: ' + so.data.projetos + ' projetos. Recarregando o painel…', 'ok');
      setTimeout(function () { location.reload(); }, 1500); return;
    }
    var r = await sb.rpc('carregar_carteira', { p: cargaPronta });
    if (r.error) { this.disabled = false; msg($('ac-carga-msg'), 'Falhou: ' + r.error.message, 'erro'); return; }
    var txt = 'Publicado: ' + r.data.projetos + ' projetos e ' + r.data.frentes + ' frentes de ' + dataBr(r.data.data_base) + '.';
    if (agendaPronta) {
      var ra = await sb.rpc('carregar_agenda', { p: agendaPronta });
      txt += ra.error ? ' A agenda NÃO foi publicada: ' + ra.error.message : ' Agenda por projeto publicada: ' + Math.round(ra.data.horas_carteira).toLocaleString('pt-BR') + ' h.';
    }
    if (alocPronta) {
      var rl = await sb.rpc('carregar_alocacao', { p: alocPronta });
      txt += rl.error ? ' A agenda do Conecta NÃO foi publicada: ' + rl.error.message : ' Agenda do Conecta publicada: ' + rl.data.projetos + ' projetos.';
    }
    msg($('ac-carga-msg'), txt + ' Recarregando o painel…', 'ok');
    setTimeout(function () { location.reload(); }, 1500);
  });

  // ---------- Início ----------
  (async function () {
    var q = new URLSearchParams(location.search);
    var token = q.get('acesso');
    if (token) {
      var tipo = q.get('tipo') === 'invite' ? 'invite' : 'recovery';
      await sb.auth.signOut();
      var v = await sb.auth.verifyOtp({ token_hash: token, type: tipo });
      if (v.error) {
        history.replaceState(null, '', location.pathname);
        mostrarTela('login-form');
        msg($('login-erro'), 'Este link de acesso é inválido ou já foi usado. Peça um novo ao administrador.');
        return;
      }
      $('senha-quem').textContent = (tipo === 'invite' ? 'Bem-vindo(a)! ' : '') + 'Defina a senha de ' + (v.data.user && v.data.user.email || 'sua conta') + ' para entrar no painel.';
      mostrarTela('senha-form');
      return;
    }
    var s = await sb.auth.getSession();
    if (s.data && s.data.session) entrar(); else mostrarTela('login-form');
  })();
})();
