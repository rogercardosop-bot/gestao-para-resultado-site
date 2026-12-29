/* Glossário do painel: o que cada campo mostra, de onde vem, o que tem e como é calculado.
   Chaves: "k:<rótulo do indicador>", "c:<título do quadro>", "<nome da tabela>|<cabeçalho>",
   "<nome da tabela>|#mes" para as colunas de mês. Lido por assets/info-campos.js. */
(function () {
  'use strict';
  var SF = 'Salesforce, objeto de projetos (pnr_project__c), só a equipe EP 2.2. Chega no JSON diário entregue pelo Slack e carregado pelo administrador em Gestão de acessos.';
  var SFF = 'Salesforce, objeto de frentes (pnr_workFront__c), ligado ao projeto. Chega no mesmo JSON diário da carteira.';
  var SFG = 'Salesforce, objeto de go-live (pnr_goLive__c), sem os cancelados. Chega no JSON diário da carteira.';
  var AG = 'Portal LG - Agenda & Solicitações (Dynamics), visão “Itens Diários Alocações” exportada para Excel (ou agenda por projeto do Slack) e carregada em Gestão de acessos. Só leitura: nada é alterado no portal.';
  var CON = 'LG Conecta, tela Projetos: horas de cada consultor em cada projeto. Lida com o login de quem tem acesso e carregada como JSON em Gestão de acessos. Nada é alterado no Conecta.';
  var DB = 'Banco do painel (Supabase): cadastro de usuários e registro de acessos.';
  var CALC = 'Calculado pelo painel a partir da carteira do Salesforce.';
  var ATIVOS = 'Projetos ativos = fases Em planejamento, Em andamento, Homologação, Em encerramento e Paralisado (ficam fora Encerrado e Cancelado).';
  var FILTRO = 'Respeita os filtros de GP, fase e faixa de consumo do painel.';
  var DB_BASE = 'Data-base = a última atualização registrada nos projetos da carga.';
  var PESOS = 'Pesos: Estouro de horas 5; Encerramento > 60 dias 4; Faturamento travado no go-live 4; Término vencido 3; Faturamento atrasado no fechamento 3; Saúde em risco 3; Saldo faturável negativo 3; Paralisado sem retomada 3; Consumo ≥ 90% 2; Consumo alto no planejamento 2; Horas sem avanço proporcional 2; Homologação > 45 dias 2; Go-live vencido 2; Saldo faturável negativo (até 100 h) 1; Go-live em até 30 dias 1.';
  var REGRAS = 'Estouro de horas: ativo com consumo > 100%. Encerramento > 60 dias: em encerramento há mais de 60 dias. Faturamento travado no go-live: go-live pendente vencido há mais de 30 dias com valor a faturar. Término vencido: término antes da data-base (fases antes do encerramento). Faturamento atrasado no fechamento: em encerramento ou encerrado com faturamento pendente. Saúde em risco: saúde Crise, Crítico ou Atenção. Saldo faturável negativo: saldo < −100 h (ou de −8 a −100 h na versão leve), quando não há estouro. Paralisado sem retomada: paralisado sem data de retomada futura. Consumo ≥ 90%: planejamento ou andamento com consumo de 90% a 100%. Consumo alto no planejamento: em planejamento com consumo > 15%. Horas sem avanço proporcional: andamento ou homologação com consumo ≥ 75% e avanço efetivo < 30%. Homologação > 45 dias. Go-live vencido: go-live pendente com data no passado. Go-live em até 30 dias: go-live pendente nos próximos 30 dias.';

  var G = {};
  function def(chaves, o) { [].concat(chaves).forEach(function (k) { G[k] = o; }); }

  // ---------- campos comuns de projeto (reaproveitados nas tabelas) ----------
  var projeto = { t: 'Projeto', o: 'Nome do projeto no Salesforce, com o cliente embaixo.', f: SF + ' Campos Name e pnr_Account__c (conta).', c: 'Texto. Clicar no nome (sublinhado, com ↗) abre o projeto no GIS (Salesforce) em nova aba. Na Fila de ação, clicar no resto da linha ou do cartão abre o último acompanhamento, as datas, as horas e a agenda do Conecta.', x: 'Link = https://lg.lightning.force.com/lightning/r/pnr_project__c/ + Id do projeto (campo Id do Salesforce, que vem na carga diária) + /view.' };
  var gp = { t: 'GP', o: 'Gerente de projeto responsável.', f: SF + ' Campo pnr_Project_Manager__c.', c: 'Nome do GP. Quem entra com perfil de GP só vê os projetos em que é o gerente.' };
  var fase = { t: 'Fase', o: 'Fase atual do projeto.', f: SF + ' Campo pnr_Stage__c.', c: 'Em planejamento, Em andamento, Homologação, Em encerramento, Paralisado, Encerrado ou Cancelado.' };
  var dias = { t: 'Dias na fase', o: 'Há quantos dias o projeto está na fase atual.', f: SF + ' Campo Dias_na_Fase__c.', c: 'Número de dias. “—” quando o Salesforce não informa.' };
  var consumo = { t: 'Consumo', o: 'Quanto das horas planejadas já foi apontado.', f: SF + ' Campo Complete_Hours__c.', c: 'Percentual. Acima de 100% o projeto já usou mais horas do que o planejado.', x: 'Consumo = horas apontadas (TotalPointedHours__c) ÷ horas planejadas (TotalPlannedHours__c) × 100. O cálculo é feito no Salesforce.' };
  var saldo = { t: 'Saldo h', o: 'Horas faturáveis que ainda restam no projeto.', f: SF + ' Campo BalanceHoursBillable__c.', c: 'Horas. Negativo (em vermelho) = horas apontadas além do que foi vendido.' };
  var acao = { t: 'Próxima ação sugerida', o: 'O que fazer primeiro no projeto.', f: CALC, c: 'Texto da ação ligada ao alerta de maior peso do projeto.', x: 'Entre os alertas do projeto, vale a ação do que tem maior peso. ' + PESOS };

  def('Fila de ação|Projeto', projeto); def('Checklist de encerramento|Projeto', projeto); def('Projetos com mais horas não faturáveis|Projeto', projeto); def('Previsão por projeto|Projeto', projeto);
  def(['Fila de ação|GP', 'Checklist de encerramento|GP', 'Projetos com mais horas não faturáveis|GP', 'Previsão por projeto|GP'], gp);
  def(['Fila de ação|Fase', 'Checklist de encerramento|Fase', 'Projetos com mais horas não faturáveis|Fase', 'Previsão por projeto|Fase'], fase);
  def(['Fila de ação|Dias na fase', 'Checklist de encerramento|Dias na fase'], dias);
  def(['Fila de ação|Consumo', 'Checklist de encerramento|Consumo'], consumo);
  def(['Fila de ação|Saldo h', 'Checklist de encerramento|Saldo h'], saldo);
  def(['Fila de ação|Próxima ação sugerida', 'Checklist de encerramento|Próxima ação sugerida'], acao);

  // ---------- Fila de ação ----------
  def('Fila de ação|Prior.', { t: 'Prioridade', o: 'Ordem de atenção: junta a gravidade dos alertas com o tamanho do contrato.', f: CALC, c: 'Número; quanto maior, mais urgente. Passe o mouse no número para ver a gravidade e o tamanho usados.', x: 'Gravidade = maior peso entre os alertas + metade da soma dos demais pesos. Prioridade = gravidade × (1 + 2 × log10(1 + tamanho ÷ R$ 100 mil)). ' + PESOS });
  def('Fila de ação|Prazo', { t: 'Prazo decorrido', o: 'Quanto do prazo do projeto já passou.', f: CALC + ' Usa início (pnr_Start_Date__c) e término (pnr_End_Date__c).', c: 'Percentual. Acima de 100% o término já passou. “—” sem datas.', x: 'Prazo = (data-base − início) ÷ (término − início) × 100. ' + DB_BASE });
  def('Fila de ação|Tamanho (R$)', { t: 'Tamanho (R$)', o: 'Tamanho do contrato usado na prioridade.', f: SF + ' Campos TotalProjectValue__c e Faturamento_Pendente__c.', c: 'Valor em reais.', x: 'Tamanho = o maior entre o valor do projeto e o faturamento pendente.' });
  def('Fila de ação|A faturar / atrasado', { t: 'A faturar / atrasado', o: 'Faturamento que ainda não foi emitido.', f: SF + ' Campo Faturamento_Pendente__c.', c: 'Valor em reais. Em preto: a faturar (projeto em execução). Em vermelho: atrasado (projeto em encerramento ou encerrado). “não informado” quando o Salesforce não preencheu.' });
  def('Fila de ação|Agenda futura (Conecta)', { t: 'Agenda futura (Conecta)', o: 'Horas agendadas daqui para frente no projeto e quantos consultores têm essas horas.', f: CON, c: 'Horas · consultores. Passe o mouse para ver o total do período e quanto do saldo a agenda cobre; clique no projeto para ver cada consultor. Etiquetas: “Agenda futura sem saldo”, “Agenda futura acima do saldo”, “Sem agenda futura com saldo”. “—” = projeto não achado no Conecta.', x: 'Ligação pelo código do projeto (7–8 dígitos) no nome do Conecta e do Salesforce; projetos SOLPER e SMCO com o mesmo código ficam fora. Cobertura = horas futuras ÷ saldo faturável. Acima do saldo = horas futuras > saldo + 10% e mais de 8 h acima. Sem agenda com saldo = saldo > 8 h e nada agendado.' });
  def('Fila de ação|Saúde', { t: 'Saúde', o: 'Avaliação do GP sobre a saúde do projeto.', f: SF + ' Campo SaudeProjeto__c.', c: 'Normal, Atenção, Crítico, Crise ou “—” (não registrada). Atenção, Crítico e Crise disparam o alerta Saúde em risco.' });
  def('Fila de ação|Alertas', { t: 'Alertas', o: 'Regras de risco que o projeto dispara hoje.', f: CALC, c: 'Etiquetas: vermelho = grave, amarelo = atenção, cinza = aviso.', x: REGRAS });

  // ---------- Checklist de encerramento ----------
  def('Checklist de encerramento|Tarefas abertas', { t: 'Tarefas abertas', o: 'Tarefas do projeto ainda não concluídas no Salesforce.', f: SF + ' Campos TaskCount__c e TaskConcluded__c.', c: 'Número de tarefas.', x: 'Tarefas abertas = total de tarefas − tarefas concluídas.' });
  def('Checklist de encerramento|Fat. atrasado', { t: 'Faturamento atrasado', o: 'Valor ainda não faturado de projeto na reta final.', f: SF + ' Campo Faturamento_Pendente__c.', c: 'Valor em reais. A lista traz projetos em homologação, em encerramento e encerrados que ainda têm valor a faturar.' });

  // ---------- Carteira por GP ----------
  var porGp = 'Carteira por GP|';
  def(porGp + 'GP', { t: 'GP', o: 'Gerente de projeto. Clicar filtra o painel inteiro pela carteira dele.', f: SF + ' Campo pnr_Project_Manager__c.', c: 'Uma linha por GP com projeto ativo (ou com faturamento atrasado em projeto encerrado) e a linha Total.' });
  def(porGp + 'Ativos', { t: 'Ativos', o: 'Projetos ativos do GP.', f: CALC, c: 'Quantidade.', x: ATIVOS + ' O filtro de fase vale aqui; o de GP não.' });
  def(porGp + 'Consumo', { t: 'Consumo ponderado', o: 'Consumo de horas da carteira do GP, pesando cada projeto pelo tamanho.', f: CALC, c: 'Percentual.', x: 'Soma das horas apontadas ÷ soma das horas planejadas dos projetos ativos do GP × 100.' });
  def(porGp + 'Com alerta', { t: 'Com alerta', o: 'Projetos ativos do GP com pelo menos um alerta.', f: CALC, c: 'Quantidade.', x: REGRAS });
  def(porGp + 'Estouro', { t: 'Estouro', o: 'Projetos ativos com consumo acima de 100%.', f: CALC, c: 'Quantidade.', x: 'Conta os projetos com o alerta Estouro de horas (consumo > 100%).' });
  def(porGp + 'Término vencido', { t: 'Término vencido', o: 'Projetos com término antes da data-base e ainda não em encerramento.', f: CALC, c: 'Quantidade.', x: 'Término (pnr_End_Date__c) < data-base, nas fases Em planejamento, Em andamento, Homologação ou Paralisado.' });
  def(porGp + 'Enc. > 60d', { t: 'Encerramento > 60 dias', o: 'Projetos em encerramento há mais de 60 dias.', f: CALC + ' Usa Dias_na_Fase__c.', c: 'Quantidade.' });
  def(porGp + 'Qualidade do dado', { t: 'Qualidade do dado', o: 'Projetos ativos com cadastro incompleto no Salesforce.', f: CALC, c: 'Quantidade.', x: 'Conta projetos com algum destes: saúde não registrada; pendente maior que o valor do projeto; avanço efetivo 0% com horas apontadas; sem data de término; go-live sem data; faturamento pendente não informado.' });
  def(porGp + 'Saldo h (líquido)', { t: 'Saldo de horas (líquido)', o: 'Saldo de horas faturáveis da carteira do GP.', f: SF + ' Campo BalanceHoursBillable__c.', c: 'Horas. Líquido: os saldos negativos descontam dos positivos.', x: 'Soma do saldo faturável dos projetos ativos do GP.' });
  def(porGp + 'A faturar', { t: 'A faturar', o: 'Faturamento pendente dos projetos ainda em execução.', f: SF + ' Campo Faturamento_Pendente__c.', c: 'Valor em reais.', x: 'Soma do pendente dos projetos ativos do GP, menos os em encerramento.' });
  def(porGp + 'Fat. atrasado', { t: 'Faturamento atrasado', o: 'Faturamento pendente de projetos que já estão fechando.', f: SF + ' Campo Faturamento_Pendente__c.', c: 'Valor em reais.', x: 'Soma do pendente dos projetos do GP em encerramento ou encerrados.' });

  // ---------- Frentes ----------
  def('Frentes por equipe|Equipe', { t: 'Equipe', o: 'Equipe executora da frente de trabalho.', f: SFF + ' Equipe da frente.', c: 'Nome da equipe; “(sem equipe)” quando não preenchido.' });
  def('Frentes por equipe|Frentes ativas', { t: 'Frentes ativas', o: 'Frentes da equipe nos projetos do filtro atual.', f: SFF, c: 'Quantidade.', x: 'Frentes dos projetos no filtro, sem as de fase Encerrado ou Cancelado.' });
  def('Frentes por equipe|Estouradas', { t: 'Estouradas', o: 'Frentes que passaram das horas.', f: SFF, c: 'Quantidade.', x: 'Frente com consumo (HoursCompletePercent__c) > 100% ou saldo faturável (BalanceHoursBillable__c) < 0.' });
  def('Frentes por equipe|Horas além do saldo', { t: 'Horas além do saldo', o: 'Horas apontadas acima do saldo nas frentes da equipe.', f: SFF, c: 'Horas.', x: 'Soma dos saldos faturáveis negativos das frentes, em valor positivo.' });
  def('Frentes por equipe|Consumo', { t: 'Consumo ponderado', o: 'Consumo de horas das frentes da equipe.', f: SFF, c: 'Percentual.', x: 'Soma das horas apontadas ÷ soma das horas planejadas das frentes ativas × 100.' });
  def('Frentes estouradas|Frente', { t: 'Frente', o: 'Nome da frente de trabalho estourada.', f: SFF + ' Campo Name.', c: 'Lista as frentes com consumo > 100% ou saldo negativo, do saldo mais negativo para o menos.' });
  def('Frentes estouradas|GP do projeto', { t: 'GP do projeto', o: 'GP do projeto a que a frente pertence.', f: SF + ' Campo pnr_Project_Manager__c do projeto.', c: 'Nome.' });
  def('Frentes estouradas|Equipe', G['Frentes por equipe|Equipe']);
  def('Frentes estouradas|Responsável', { t: 'Responsável', o: 'Pessoa responsável pela frente.', f: SFF + ' Responsável da frente.', c: 'Nome.' });
  def('Frentes estouradas|Fase', { t: 'Fase da frente', o: 'Fase atual da frente (não do projeto).', f: SFF + ' Campo workFrontStage__c.', c: 'Texto.' });
  def('Frentes estouradas|Consumo', { t: 'Consumo da frente', o: 'Quanto das horas planejadas da frente já foi apontado.', f: SFF + ' Campo HoursCompletePercent__c.', c: 'Percentual.', x: 'Horas apontadas da frente ÷ horas planejadas da frente × 100 (calculado no Salesforce).' });
  def('Frentes estouradas|Saldo h', { t: 'Saldo da frente', o: 'Horas faturáveis que restam na frente.', f: SFF + ' Campo BalanceHoursBillable__c.', c: 'Horas; negativo = além do saldo.' });

  // ---------- Faturável × não faturável ----------
  var nf = 'Projetos com mais horas não faturáveis|';
  def(nf + 'Faturáveis', { t: 'Horas faturáveis', o: 'Horas apontadas que serão cobradas do cliente.', f: SF + ' Campo TotalBillableClaimedHours__c.', c: 'Horas. A tabela traz os 15 projetos ativos com mais horas não faturáveis.' });
  def(nf + 'Não faturáveis', { t: 'Horas não faturáveis', o: 'Horas apontadas que não serão cobradas (custo sem receita).', f: SF + ' Campo TotalNonBillableClaimedHours__c.', c: 'Horas.' });
  def(nf + 'Vazamento', { t: 'Vazamento', o: 'De cada 100 horas trabalhadas, quantas não serão cobradas.', f: CALC, c: 'Percentual.', x: 'Vazamento = não faturáveis ÷ (faturáveis + não faturáveis) × 100.' });
  def(nf + 'SM não fat.', { t: 'SM não faturável', o: 'Horas extras concedidas por solicitação de mudança (SM) sem cobrança.', f: SF + ' Campo NonBillableSMHours__c.', c: 'Horas.' });
  def(nf + 'Cobrança', { t: 'Tipo de cobrança', o: 'Como o projeto é cobrado.', f: SF + ' Campo Tipo_de_Cobranca__c.', c: 'Texto.' });

  // ---------- Previsão ----------
  var pj = 'Próximos 90 dias|';
  def(pj + 'Janela', { t: 'Janela', o: 'Período contado a partir da data-base.', f: CALC, c: 'Já vencidos, até 30 dias, 31–60 dias e 61–90 dias.', x: DB_BASE });
  def(pj + 'Términos', { t: 'Términos', o: 'Projetos que terminam na janela.', f: CALC + ' Usa pnr_End_Date__c.', c: 'Quantidade.', x: 'Projetos ativos, sem os em encerramento, com término dentro da janela. “Já vencidos” = término antes da data-base.' });
  def(pj + 'Go-lives pendentes', { t: 'Go-lives pendentes', o: 'Go-lives ainda não realizados que caem na janela.', f: SFG + ' Campos goLiveDate__c e status__c.', c: 'Quantidade.', x: 'Projetos ativos com a última data de go-live na janela e status diferente de Realizado.' });
  def(pj + 'A faturar (término na janela)', { t: 'A faturar (término na janela)', o: 'Valor ainda a faturar dos projetos que terminam na janela.', f: SF + ' Campo Faturamento_Pendente__c.', c: 'Valor em reais.', x: 'Soma do pendente dos projetos contados em Términos.' });
  def(pj + 'Saldo h (término na janela)', { t: 'Saldo h (término na janela)', o: 'Saldo de horas faturáveis de quem termina na janela.', f: SF + ' Campo BalanceHoursBillable__c.', c: 'Horas.', x: 'Soma do saldo dos projetos contados em Términos.' });
  def(pj + 'Projetos', { t: 'Projetos', o: 'Os projetos de cada janela.', f: CALC, c: 'Nomes dos projetos que terminam ou têm go-live na janela.' });
  var pv = 'Previsão por projeto|';
  def(pv + 'Consumo hoje', { t: 'Consumo hoje', o: 'Horas apontadas ÷ planejadas na data-base.', f: SF + ' Campos TotalPointedHours__c e TotalPlannedHours__c.', c: 'Percentual.', x: 'Horas apontadas ÷ horas planejadas × 100.' });
  def(pv + 'Projeção ao término', { t: 'Projeção ao término', o: 'Quanto do planejado o projeto deve ter consumido quando terminar, se nada mudar.', f: CALC + ' Usa o histórico das cargas (fotos da carteira).', c: 'Percentual do planejado. Em vermelho acima de 110%.', x: 'Pelo ritmo (com 4 fotos em pelo menos 21 dias, nas últimas 5 semanas): apontadas + ritmo diário × dias até o término. Indicativa (sem histórico): apontadas ÷ avanço, onde avanço = média do % efetivo e do % do prazo, só se os dois diferem em até 25 pontos e o avanço passa de 20%. Resultado ÷ planejadas × 100.' });
  def(pv + 'Horas além do plano', { t: 'Horas além do plano', o: 'Quantas horas a projeção passa do planejado.', f: CALC, c: 'Horas.', x: 'Horas projetadas ao término − horas planejadas (só quando positivo).' });
  def(pv + 'Ritmo / avanço usado', { t: 'Ritmo / avanço usado', o: 'A base da previsão.', f: CALC, c: 'Pelo ritmo: horas por semana. Indicativa: o avanço estimado em %.', x: 'Ritmo = horas apontadas a mais ÷ dias corridos entre a foto mais antiga da janela e a de hoje (mostrado × 7, por semana).' });
  def(pv + 'Saldo faturável zera em', { t: 'Saldo faturável zera em', o: 'Data em que o saldo faturável acaba no ritmo atual.', f: CALC, c: 'Data, com quantos dias antes do término. Só existe na previsão pelo ritmo.', x: 'Data-base + saldo faturável ÷ ritmo diário.' });
  def(pv + 'Término', { t: 'Término', o: 'Data de término prevista do projeto.', f: SF + ' Campo pnr_End_Date__c.', c: 'Data.' });
  def(pv + 'Método', { t: 'Método', o: 'Como a previsão foi feita.', f: CALC, c: '“Ritmo (n fotos)”: usa as horas realmente consumidas entre as cargas. “Indicativa”: usa consumo ÷ avanço; ler como sinal, não como número.' });

  // ---------- Agenda (portal) ----------
  var ag = 'Agenda por GP|';
  def(ag + 'GP', { t: 'GP', o: 'GP da carteira que pediu a agenda. Clicar filtra a seção por ele.', f: AG + ' Campo “Solicitado por”.', c: 'Nome.' });
  def(ag + 'Ativos', { t: 'Ativos', o: 'Projetos ativos do GP na carteira.', f: SF, c: 'Quantidade.', x: ATIVOS });
  def(ag + 'Saldo líquido', { t: 'Saldo líquido', o: 'Saldo de horas faturáveis dos projetos ativos do GP.', f: SF + ' Campo BalanceHoursBillable__c.', c: 'Horas; negativos descontam dos positivos.', x: 'Soma do saldo faturável dos projetos ativos do GP.' });
  def(ag + 'Último término', { t: 'Último término', o: 'O término mais distante entre os projetos ativos do GP.', f: SF + ' Campo pnr_End_Date__c.', c: 'Data. A agenda é comparada com o saldo até esta data.' });
  def(ag + 'Agendado até lá', { t: 'Agendado até lá', o: 'Horas que o GP pediu na agenda até o último término.', f: AG, c: 'Horas (canceladas ficam fora; “30min” e “1h30min” convertidos).', x: 'Soma das horas da agenda pedidas pelo GP, da data da exportação até o mês do último término.' });
  def(ag + 'Agenda ÷ saldo', { t: 'Agenda ÷ saldo', o: 'Se a agenda pedida cabe no saldo da carteira.', f: CALC + ' Agenda do portal + saldo do Salesforce.', c: 'Percentual com barra. Vermelho acima de 100% (agenda maior que o saldo); amarelo abaixo de 25% (pouca agenda para o saldo).', x: 'Agendado até lá ÷ saldo líquido × 100. “—” quando o saldo é zero ou negativo.' });
  def(ag + '#mes', { t: 'Horas do mês', o: 'Horas agendadas no mês.', f: AG, c: 'Horas; “·” = nada agendado.' });
  def(ag + 'Depois', { t: 'Depois', o: 'Horas agendadas depois do último mês mostrado.', f: AG, c: 'Horas.' });
  def(ag + 'Sinal', { t: 'Sinal', o: 'Leitura rápida da linha.', f: CALC, c: 'Agenda acima do saldo; Pouca agenda para o saldo (< 25%); Agenda sem saldo na carteira (saldo ≤ 0); Sem pedidos no próprio nome (GP com projetos, sem agenda pedida por ele); Sem projeto ativo na carteira.' });
  var ap = 'Agenda por projeto|';
  def(ap + 'Projeto', projeto); def(ap + 'GP', gp);
  def(ap + 'Consultores', { t: 'Consultores', o: 'Consultores com agenda no projeto.', f: AG, c: 'Quantidade.' });
  def(ap + 'Saldo líquido', { t: 'Saldo do projeto', o: 'Saldo de horas faturáveis do projeto.', f: SF + ' Campo BalanceHoursBillable__c.', c: 'Horas.' });
  def(ap + 'Agendado', { t: 'Agendado', o: 'Horas agendadas no projeto.', f: AG, c: 'Horas.', x: 'Soma das horas agendadas ligadas ao projeto pelo código de 7 dígitos.' });
  def(ap + 'Agenda ÷ saldo', { t: 'Agenda ÷ saldo', o: 'Se a agenda do projeto cabe no saldo.', f: CALC, c: 'Percentual; vermelho acima de 100% ou sem saldo.', x: 'Agendado ÷ saldo do projeto × 100.' });
  def(ap + '#mes', G[ag + '#mes']);
  var ch = 'Consultores por mês|';
  def(ch + 'Consultor', { t: 'Consultor', o: 'Profissional com agenda pedida pelos GPs da carteira.', f: AG, c: 'Nome.' });
  def(ch + 'GP que pediu', { t: 'GP que pediu', o: 'GPs da carteira que pediram agenda desse consultor.', f: AG + ' Campo “Solicitado por”.', c: 'Nomes.' });
  def(ch + '#mes', { t: 'Horas do mês', o: 'Horas do consultor no mês, pedidas pela carteira.', f: AG, c: 'Horas; quanto mais escura a célula, mais horas.' });
  def(ch + 'Total', { t: 'Total', o: 'Soma das horas do consultor nos meses mostrados.', f: AG, c: 'Horas.' });
  def(ch + 'Outras equipes', { t: 'Outras equipes', o: 'Horas do mesmo consultor pedidas por quem não é GP da carteira.', f: AG, c: 'Horas, até o último mês mostrado.' });

  // ---------- Gestão de acessos ----------
  var us = 'Usuários do painel|';
  def(us + 'Nome', { t: 'Nome', o: 'Pessoa com acesso ao painel.', f: DB, c: 'Nome cadastrado pelo administrador.' });
  def(us + 'E-mail', { t: 'E-mail', o: 'E-mail de login.', f: DB, c: 'Texto.' });
  def(us + 'Perfil', { t: 'Perfil', o: 'O que a pessoa pode ver.', f: DB, c: 'Administrador (tudo e a gestão de acessos), Liderança (toda a carteira) ou GP (só os próprios projetos).' });
  def(us + 'Carteira (GP)', { t: 'Carteira (GP)', o: 'Nome do GP no Salesforce ligado ao usuário.', f: DB, c: 'Para o perfil GP, só os projetos com esse GP aparecem.' });
  def(us + 'Situação', { t: 'Situação', o: 'Estado do acesso.', f: DB, c: 'Ativo (senha criada), Aguardando 1º acesso ou Bloqueado.' });
  def(us + 'Último acesso', { t: 'Último acesso', o: 'Última vez que a pessoa abriu o painel.', f: DB + ' Registro de acessos.', c: 'Data e hora.' });
  def(us + 'Ações', { t: 'Ações', o: 'O que o administrador pode fazer com o usuário.', f: DB, c: 'Editar, gerar link de 1º acesso ou de nova senha, bloquear/reativar e remover.' });
  var rg = 'Registro de acessos|';
  def(rg + 'Quando', { t: 'Quando', o: 'Data e hora do evento.', f: DB, c: 'Data e hora.' });
  def(rg + 'Quem', { t: 'Quem', o: 'Usuário que gerou o evento.', f: DB, c: 'E-mail.' });
  def(rg + 'Evento', { t: 'Evento', o: 'Tipo do que aconteceu.', f: DB, c: 'Entrada, carga da carteira, carga da agenda, carga da alocação do Conecta, alteração de usuário etc.' });
  def(rg + 'Detalhe', { t: 'Detalhe', o: 'Informação complementar do evento.', f: DB, c: 'Texto.' });

  // ---------- Indicadores (quadros com número) ----------
  def('k:Projetos ativos', { t: 'Projetos ativos', o: 'Quantos projetos estão em execução na carteira.', f: SF + ' Campo pnr_Stage__c.', c: 'Quantidade.', x: ATIVOS + ' ' + FILTRO });
  def('k:Consumo de horas', { t: 'Consumo de horas', o: 'Quanto das horas da carteira ativa já foi consumido.', f: SF + ' Campos TotalPointedHours__c, TotalPlannedHours__c, TotalInitialHours__c e BillableSMHours__c.', c: 'Dois percentuais: do plano aprovado e do escopo vendido.', x: 'Do plano = Σ apontadas ÷ Σ planejadas × 100. Do escopo = Σ apontadas ÷ Σ (horas iniciais + horas de SM faturáveis) × 100. Só projetos ativos. ' + FILTRO });
  def('k:Saldo de horas faturáveis', { t: 'Saldo de horas faturáveis', o: 'Horas faturáveis que ainda restam na carteira ativa.', f: SF + ' Campo BalanceHoursBillable__c.', c: 'Horas (líquido) e, embaixo, quantos projetos estão negativos e quanto somam.', x: 'Σ saldo faturável dos projetos ativos; os negativos descontam dos positivos. ' + FILTRO });
  def('k:Estouro de horas (>100%)', { t: 'Estouro de horas', o: 'Projetos ativos que já usaram mais horas do que o planejado.', f: CALC, c: 'Quantidade, e quantos mais têm saldo faturável negativo sem estouro.', x: 'Consumo (Complete_Hours__c) > 100%. ' + FILTRO });
  def('k:Término vencido', { t: 'Término vencido', o: 'Projetos com data de término no passado e ainda não em encerramento.', f: CALC + ' Usa pnr_End_Date__c.', c: 'Quantidade.', x: 'Término < data-base, nas fases Em planejamento, Em andamento, Homologação e Paralisado. ' + DB_BASE });
  def('k:Prazo replanejado', { t: 'Prazo replanejado', o: 'Projetos cujo término atual é depois do término original.', f: SF + ' Campos pnr_End_Date__c e Data_de_T_rmino_Original__c.', c: 'Quantidade, sobre quantos têm término original, e o atraso médio em dias.', x: 'Desvio = término atual − término original (dias). Conta quem tem desvio > 0; média só desses.' });
  def('k:Encerramento > 60 dias', { t: 'Encerramento > 60 dias', o: 'Projetos parados na fase de encerramento.', f: SF + ' Campo Dias_na_Fase__c.', c: 'Quantidade, sobre o total em encerramento.', x: 'Fase Em encerramento e dias na fase > 60.' });
  def('k:A faturar', { t: 'A faturar', o: 'Faturamento ainda a emitir dos projetos em execução.', f: SF + ' Campo Faturamento_Pendente__c.', c: 'Valor em reais.', x: 'Σ pendente dos projetos ativos, sem os em encerramento. ' + FILTRO });
  def('k:Faturamento atrasado', { t: 'Faturamento atrasado', o: 'Faturamento pendente de projetos que já estão fechando ou fechados.', f: SF + ' Campo Faturamento_Pendente__c.', c: 'Valor em reais.', x: 'Σ pendente dos projetos em encerramento e encerrados. ' + FILTRO });
  def('k:Qualidade do dado', G[porGp + 'Qualidade do dado']);
  def('k:Em homologação + encerramento', { t: 'Em homologação + encerramento', o: 'Projetos na reta final.', f: SF + ' Campo pnr_Stage__c.', c: 'Quantidade.', x: 'Fase Homologação ou Em encerramento. ' + FILTRO });
  def('k:Mediana de dias em encerramento', { t: 'Mediana de dias em encerramento', o: 'Tempo típico que os projetos ficam em encerramento.', f: SF + ' Campo Dias_na_Fase__c.', c: 'Dias. Meta sugerida: até 30.', x: 'Mediana dos dias na fase dos projetos em encerramento (metade fica acima, metade abaixo).' });
  def('k:Saldo de horas a liberar', { t: 'Saldo de horas a liberar', o: 'Saldo de horas dos projetos na reta final.', f: SF + ' Campo BalanceHoursBillable__c.', c: 'Horas.', x: 'Σ saldo faturável dos projetos em homologação e em encerramento.' });
  def('k:Faturamento atrasado no fechamento', G['k:Faturamento atrasado']);
  def('k:Horas apontadas faturáveis', { t: 'Horas apontadas faturáveis', o: 'Horas trabalhadas que viram receita.', f: SF + ' Campo TotalBillableClaimedHours__c.', c: 'Horas.', x: 'Σ dos projetos ativos. ' + FILTRO });
  def('k:Horas apontadas não faturáveis', { t: 'Horas apontadas não faturáveis', o: 'Horas trabalhadas sem cobrança.', f: SF + ' Campo TotalNonBillableClaimedHours__c.', c: 'Horas.', x: 'Σ dos projetos ativos. ' + FILTRO });
  def('k:Vazamento', { t: 'Vazamento', o: 'De cada 100 horas trabalhadas, quantas não serão cobradas.', f: CALC, c: 'Percentual.', x: 'Σ não faturáveis ÷ (Σ faturáveis + Σ não faturáveis) × 100, projetos ativos.' });
  def('k:SM não faturável concedida', { t: 'SM não faturável concedida', o: 'Horas extras dadas ao cliente sem cobrança por solicitação de mudança.', f: SF + ' Campo NonBillableSMHours__c.', c: 'Horas e % sobre as horas planejadas.', x: 'Σ SM não faturável ÷ Σ horas planejadas × 100, projetos ativos.' });
  def('k:Estouro previsto', { t: 'Estouro previsto', o: 'Projetos ainda dentro do planejado que devem estourar até o término.', f: CALC + ' Histórico das cargas.', c: 'Quantidade, sobre os projetos com base para prever.', x: 'Projeção ao término > 110% do planejado ou, pelo ritmo, saldo faturável acabando antes do término. Veja “Projeção ao término”.' });
  def('k:Horas além do planejado (previsão)', { t: 'Horas além do planejado', o: 'Quantas horas os projetos com estouro previsto devem passar do plano.', f: CALC, c: 'Horas.', x: 'Σ (horas projetadas ao término − planejadas) dos projetos com estouro previsto.' });
  def('k:Saldo acaba antes do término', { t: 'Saldo acaba antes do término', o: 'Projetos cujo saldo faturável zera antes da data de término, no ritmo atual.', f: CALC, c: 'Quantidade. Só existe com a previsão pelo ritmo (histórico de cargas).', x: 'Data-base + saldo ÷ ritmo diário < término.' });
  def('k:Términos nos próximos 30 dias', { t: 'Términos nos próximos 30 dias', o: 'Projetos que terminam em até 30 dias.', f: SF + ' Campo pnr_End_Date__c.', c: 'Quantidade.', x: 'Projetos ativos, sem os em encerramento, com término entre a data-base e +30 dias.' });
  def('k:A faturar de quem termina em 90 dias', { t: 'A faturar de quem termina em 90 dias', o: 'Valor pendente dos projetos que terminam nos próximos 90 dias.', f: SF + ' Campo Faturamento_Pendente__c.', c: 'Valor em reais.', x: 'Σ pendente dos projetos com término entre a data-base e +90 dias.' });
  def('k:Horas agendadas', { t: 'Horas agendadas', o: 'Horas da carteira na agenda do portal, daqui para frente.', f: AG, c: 'Horas.', x: 'Σ horas agendadas pelos GPs da carteira, da data da exportação em diante, sem canceladas.' });
  def('k:Neste mês e no próximo', { t: 'Neste mês e no próximo', o: 'Agenda de curto prazo.', f: AG, c: 'Horas e consultores.', x: 'Σ horas agendadas no mês atual e no seguinte.' });
  def('k:Consultores agendados', { t: 'Consultores agendados', o: 'Consultores com pelo menos um dia na agenda da carteira.', f: AG, c: 'Quantidade.' });
  def('k:Agenda ÷ saldo líquido', { t: 'Agenda ÷ saldo líquido', o: 'Se a agenda pedida cabe no saldo de horas da carteira.', f: CALC + ' Agenda do portal + saldo do Salesforce.', c: 'Percentual. Vermelho acima de 100% ou sem saldo; amarelo abaixo de 25%.', x: 'Horas agendadas até o último término dos projetos ativos ÷ saldo líquido faturável desses projetos × 100.' });
  def('k:Mesmos consultores, outras equipes', { t: 'Mesmos consultores, outras equipes', o: 'Horas dos consultores da carteira pedidas por quem não é GP da EP 2.2.', f: AG, c: 'Horas. Mostra concorrência pela agenda.' });
  def('k:Usuários ativos', { t: 'Usuários ativos', o: 'Pessoas que já criaram a senha.', f: DB, c: 'Quantidade.' });
  def('k:Aguardando 1º acesso', { t: 'Aguardando 1º acesso', o: 'Pessoas liberadas que ainda não criaram a senha.', f: DB, c: 'Quantidade.' });
  def('k:Bloqueados', { t: 'Bloqueados', o: 'Usuários sem acesso ao painel.', f: DB, c: 'Quantidade.' });
  def('k:Acessos em 7 dias', { t: 'Acessos em 7 dias', o: 'Quantas vezes o painel foi aberto na última semana.', f: DB + ' Registro de acessos.', c: 'Quantidade.' });
  def('k:Última carga de dados', { t: 'Última carga de dados', o: 'Data-base da carteira publicada e quem carregou.', f: DB + ' Tabela de cargas.', c: 'Data. Mais de 2 dias úteis sem carga = aviso de dado velho.' });

  // ---------- Quadros (gráficos e tabelas) ----------
  def('c:Qualidade do dado', { t: 'Qualidade do dado', o: 'Problemas de cadastro no Salesforce, por tipo.', f: CALC, c: 'Tipos com a quantidade de projetos; clique para ver quais. Fica fora da pontuação de risco.', x: G[porGp + 'Qualidade do dado'].x });
  def('c:Fase × consumo de horas', { t: 'Fase × consumo de horas', o: 'Projetos ativos por fase e faixa de consumo.', f: SF + ' Campos pnr_Stage__c e Complete_Hours__c.', c: 'Contagem por célula. Verde = esperado para a fase, amarelo = atenção, vermelho = crítico. Clique abre a Fila filtrada.', x: 'Faixas: 0–25%, 25–50%, 50–75%, 75–90%, 90–100%, >100%. Ex.: em planejamento, só 0–25% é esperado; em andamento, até 75%; acima de 100% é sempre crítico.' });
  def('c:Consumo de horas × andamento', { t: 'Consumo de horas × andamento', o: 'Se o projeto gasta horas no mesmo ritmo em que avança.', f: SF + ' Campos Complete_Hours__c, EffectiveCompletePercent__c e TotalPlannedHours__c.', c: 'Um ponto por projeto ativo, do tamanho das horas planejadas. Em rosa, na faixa “Sem data” à direita: projetos sem data de início ou de término (ou com término antes do início), em que não dá para calcular o prazo decorrido.', x: 'Eixo vertical: consumo de horas (Complete_Hours__c). Eixo horizontal, conforme o seletor: % do prazo decorrido = (data-base − início) ÷ (término − início) × 100, ou % concluído efetivo (EffectiveCompletePercent__c). Acima da diagonal: gasta mais rápido do que avança.' });
  def('c:Data de go-live × consumo de horas', { t: 'Data de go-live × consumo de horas', o: 'Go-lives no tempo comparados com o consumo de horas.', f: SFG + ' + ' + SF, c: 'Um ponto por projeto ativo; ponto vazado = realizado; faixa “Sem go-live” à direita.', x: 'Data do go-live = maior goLiveDate__c entre os go-lives não cancelados do projeto.' });
  def('c:Alertas mais frequentes', { t: 'Alertas mais frequentes', o: 'Quantos projetos disparam cada regra.', f: CALC, c: 'Barras por alerta.', x: REGRAS });
  def('c:Aprendizado dos encerrados', { t: 'Aprendizado dos encerrados', o: 'Com que consumo de horas os projetos fecharam.', f: SF, c: 'Projetos encerrados por faixa de consumo final, média e horas não usadas.', x: 'Horas não usadas = Σ max(0, planejadas − apontadas) dos encerrados com horas planejadas.' });
  def('c:Fila de ação priorizada', { t: 'Fila de ação priorizada', o: 'Projetos que pedem ação, na ordem de prioridade.', f: CALC + ' Agenda futura vem do LG Conecta.', c: 'Projetos ativos e os que têm alerta, em cartões agrupados por urgência (ou em tabela, pelo botão Tabela). Agir agora = algum alerta grave (vermelho); Atenção = alertas amarelos; Acompanhar = só avisos ou sem alerta. Cada cartão traz consumo × prazo, saldo, valor a faturar, agenda do Conecta, a tendência desde a última carga (horas apontadas, saldo, consumo, término, fase e faturamento comparados com a foto da carga anterior), os alertas e a próxima ação. Clique no cartão para ver o último acompanhamento e as datas.', x: G['Fila de ação|Prior.'].x });
  def('c:Há quanto tempo os projetos estão na reta final', { t: 'Reta final por tempo na fase', o: 'Projetos em homologação ou encerramento por dias na fase.', f: SF + ' Campo Dias_na_Fase__c.', c: 'Faixas 0–30, 31–60, 61–90, 91–180 e > 180 dias.' });
  def('c:Checklist de encerramento', { t: 'Checklist de encerramento', o: 'O que falta para fechar cada projeto da reta final.', f: SF, c: 'Projetos em homologação, em encerramento e encerrados com faturamento pendente.' });
  def('c:Carteira por gerente de projeto', { t: 'Carteira por GP', o: 'Projetos ativos de cada GP e onde estão os alertas.', f: CALC, c: 'Uma linha por GP e o total (bate com a Visão geral).' });
  def('c:Frentes ativas por equipe', { t: 'Frentes ativas por equipe', o: 'Onde o estouro acontece, por equipe executora.', f: SFF, c: 'Uma linha por equipe.' });
  def('c:Frentes estouradas', { t: 'Frentes estouradas', o: 'Frentes ativas com consumo > 100% ou saldo negativo.', f: SFF, c: 'Uma linha por frente.' });
  def('c:Faturável: horas apontadas ÷ planejadas', { t: 'Faturável ÷ planejadas', o: 'Quanto do planejado foi consumido em horas cobráveis, por GP e fase.', f: SF + ' Campos TotalBillableClaimedHours__c e TotalPlannedHours__c.', c: 'Mapa de calor de 0% a 100%.', x: 'Σ horas faturáveis apontadas ÷ Σ horas planejadas × 100, por célula.' });
  def('c:Não faturável: horas apontadas ÷ planejadas', { t: 'Não faturável ÷ planejadas', o: 'Quanto do planejado foi consumido em horas sem cobrança, por GP e fase.', f: SF + ' Campos TotalNonBillableClaimedHours__c e TotalPlannedHours__c.', c: 'Mapa de calor de 0% a 40%.', x: 'Σ horas não faturáveis apontadas ÷ Σ horas planejadas × 100, por célula.' });
  def('c:Vazamento: % das horas apontadas que não são faturáveis', { t: 'Vazamento por GP e fase', o: 'De cada 100 horas trabalhadas, quantas não serão cobradas.', f: CALC, c: 'Mapa de calor; clique abre a Fila daquele GP e fase.', x: 'Σ não faturáveis ÷ (Σ faturáveis + Σ não faturáveis) × 100, por célula.' });
  def('c:Projetos com mais horas não faturáveis', { t: 'Projetos com mais horas não faturáveis', o: 'Os 15 projetos ativos com mais horas sem cobrança.', f: SF, c: 'Uma linha por projeto.' });
  def('c:Próximos 30, 60 e 90 dias', { t: 'Próximos 30, 60 e 90 dias', o: 'O que vence em cada janela a partir da data-base.', f: SF + ' + ' + SFG, c: 'Términos, go-lives, valor a faturar e saldo de quem termina.' });
  def('c:Previsão de consumo por projeto', { t: 'Previsão de consumo por projeto', o: 'Projeção das horas até o término.', f: CALC + ' Histórico das cargas.', c: 'Projetos com base para prever.', x: G[pv + 'Projeção ao término'].x });
  def('c:Agenda × saldo de horas por GP', { t: 'Agenda × saldo por GP', o: 'Se a agenda que cada GP pediu cabe no saldo dos projetos dele.', f: AG + ' + saldo do Salesforce.', c: 'Uma linha por GP, meses à frente e total.' });
  def('c:Agenda por projeto', { t: 'Agenda por projeto', o: 'Horas agendadas no portal por projeto.', f: AG, c: 'Só aparece quando a agenda traz o projeto (código de 7 dígitos).' });
  def('c:Consultores × mês', { t: 'Consultores × mês', o: 'Horas agendadas por consultor em cada mês.', f: AG, c: 'Mapa de calor por consultor.' });
  def('c:Usuários', { t: 'Usuários', o: 'Quem pode entrar no painel e o que vê.', f: DB, c: 'Uma linha por pessoa.' });
  def('c:Registro de acessos', { t: 'Registro de acessos', o: 'Tudo o que acontece no painel: entradas, cargas, mudanças de usuário.', f: DB, c: 'Eventos mais recentes primeiro.' });

  def('c:Adicionar usuário', { t: 'Adicionar usuário', o: 'Libera o acesso de uma pessoa ao painel.', f: DB, c: 'Nome, e-mail, perfil (Administrador, Liderança ou GP) e, para GP, o nome dele no Salesforce. Depois gere o link de 1º acesso para a pessoa criar a senha.' });
  def('c:Atualizar dados da carteira', { t: 'Atualizar dados da carteira', o: 'Carga do dia: publica a carteira nova no painel.', f: 'JSON diário entregue pelo Slack (carteira do Salesforce), mais o JSON de agenda do Slack e o JSON de alocação do LG Conecta, se houver.', c: 'Selecione os arquivos, confira com os totais do relatório do Salesforce e publique.', x: 'Antes de publicar, o painel confere: todas as partes do JSON, total de projetos e frentes, nenhum projeto repetido, frentes com projeto, campos presentes, faturáveis + não faturáveis = apontadas, números no formato certo e divergência de até 0,5% com o Salesforce. O banco recusa data-base mais antiga que a última carga.' });
  def('c:Atualizar agenda dos consultores', { t: 'Atualizar agenda dos consultores', o: 'Carrega a planilha da agenda do portal.', f: AG, c: 'Planilha “Itens Diários Alocações”. Substitui a agenda atual; o banco recusa exportação mais antiga que a última carregada.' });

  // ---------- Agenda por projeto (LG Conecta) ----------
  var CON2 = CON + ' A leitura abre cada consultor de cada projeto e soma a agenda dia a dia (data, horas e quem pediu, o “proprietário” no Conecta).';
  var LIGA = 'Ligação com a carteira pelo código do projeto (7–8 dígitos) no nome do Conecta e do Salesforce; projetos SOLPER e SMCO com o mesmo código ficam fora (outra área). Só projetos ativos: em planejamento, em andamento, homologação ou em encerramento.';
  def('k:Agenda futura (Conecta)', { t: 'Agenda futura (Conecta)', o: 'Horas agendadas daqui para frente nos projetos ativos da carteira.', f: CON2, c: 'Horas e quantos projetos ativos têm agenda futura.', x: 'Σ horas agendadas a partir da data da leitura, nos projetos ativos do filtro. ' + LIGA });
  def('k:Sem agenda futura com saldo', { t: 'Sem agenda futura com saldo', o: 'Projetos ativos com saldo de horas e ninguém agendado daqui para frente.', f: CON2 + ' Saldo: ' + SF + ' Campo BalanceHoursBillable__c.', c: 'Quantidade e o saldo somado desses projetos.', x: 'Saldo faturável > 8 h e 0 h agendadas a partir da data da leitura.' });
  def('k:Agenda acima do saldo ou sem saldo', { t: 'Agenda acima do saldo ou sem saldo', o: 'Projetos com mais horas agendadas do que o saldo que resta.', f: CON2 + ' Saldo do Salesforce.', c: 'Quantidade e as horas agendadas além do saldo.', x: 'Sem saldo: agenda futura > 0 e saldo ≤ 0. Acima: agenda futura > saldo + 10% e mais de 8 h acima. Horas além = Σ (agenda futura − saldo positivo).' });
  def('k:Agenda fora do prazo', { t: 'Agenda fora do prazo', o: 'Agenda que não combina com o término do projeto.', f: CON2 + ' Término: ' + SF + ' Campo pnr_End_Date__c.', c: 'Quantidade de projetos.', x: 'Agenda depois do término: o último mês com agenda futura é depois do mês do término. Agenda acaba antes do término: o último mês agendado é antes do mês do término, ainda há saldo > 8 h e o projeto não está em encerramento.' });
  def('k:Agenda pedida por outra pessoa', { t: 'Agenda pedida por outra pessoa', o: 'Projetos em que a maior parte da agenda futura foi pedida por quem não é o GP do projeto.', f: CON2 + ' GP: ' + SF + ' Campo pnr_Project_Manager__c.', c: 'Quantidade. Não é erro: pode ser coordenação ou outra área pedindo; serve para saber com quem falar.', x: 'Horas futuras pedidas pelo GP do projeto < 50% das horas futuras (nome comparado sem acento e sem maiúsculas).' });
  def('c:Agenda do Conecta por GP', { t: 'Agenda do Conecta por GP', o: 'A agenda futura da carteira de cada GP, comparada com o saldo.', f: CON2, c: 'Uma linha por GP e o total. Meses: todas as horas agendadas no mês (o mês atual inclui os dias já passados).' });
  def('c:Agenda do Conecta por projeto', { t: 'Agenda do Conecta por projeto', o: 'Cada projeto ativo com a agenda do Conecta: até quando há gente agendada, quem pediu e se cabe no saldo.', f: CON2, c: 'Uma linha por projeto, primeiro os com problema. Clique na linha para ver cada consultor, o período dele e quem pediu.' });
  var ag1 = 'Agenda do Conecta por GP|', ag2 = 'Agenda do Conecta por projeto|';
  def(ag1 + 'GP', gp);
  def(ag1 + 'Ativos', { t: 'Ativos', o: 'Projetos ativos do GP.', f: SF, c: 'Quantidade.', x: 'Fases Em planejamento, Em andamento, Homologação e Em encerramento.' });
  def(ag1 + 'Com agenda futura', { t: 'Com agenda futura', o: 'Projetos ativos do GP com alguém agendado daqui para frente.', f: CON2, c: 'Quantidade.' });
  def(ag1 + 'Sem agenda com saldo', G['k:Sem agenda futura com saldo']);
  def([ag1 + 'Agenda futura', ag2 + 'Agenda futura'], { t: 'Agenda futura', o: 'Horas agendadas daqui para frente.', f: CON2, c: 'Horas; no projeto, também quantos consultores.', x: 'Σ horas com data a partir da leitura.' });
  def([ag1 + 'Saldo faturável', ag2 + 'Saldo h'], saldo);
  def(ag1 + 'Agenda ÷ saldo', { t: 'Agenda ÷ saldo', o: 'Quanto do saldo faturável a agenda futura já ocupa.', f: CALC + ' Conecta + Salesforce.', c: 'Percentual. Vermelho acima de 100% ou “sem saldo”; amarelo abaixo de 25%.', x: 'Agenda futura ÷ saldo faturável líquido (negativos descontam) × 100.' });
  def(ag1 + 'Pedido pelo GP', { t: 'Pedido pelo GP', o: 'Quanto da agenda futura o próprio GP pediu.', f: CON2, c: 'Percentual.', x: 'Horas futuras com proprietário = GP do projeto ÷ horas futuras × 100.' });
  def(ag1 + 'Alertas de agenda', { t: 'Alertas de agenda', o: 'Quantos sinais de agenda os projetos do GP têm.', f: CALC, c: 'Soma das situações (sem saldo, acima do saldo, sem agenda com saldo) e dos alertas (depois do término, acaba antes do término, pedida por outra pessoa).' });
  def([ag1 + '#mes', ag2 + '#mes'], { t: 'Horas do mês', o: 'Horas agendadas no mês.', f: CON2, c: 'Horas; “·” = nada agendado.' });
  def(ag2 + 'Projeto', projeto); def(ag2 + 'GP', gp); def(ag2 + 'Fase', fase);
  def(ag2 + 'Término', { t: 'Término', o: 'Data de término do projeto.', f: SF + ' Campo pnr_End_Date__c.', c: 'Data.' });
  def(ag2 + 'Agenda até', { t: 'Agenda até', o: 'Último mês com alguém agendado no projeto.', f: CON2, c: 'Mês/ano. Compare com o término.' });
  def(ag2 + 'Pedido por', { t: 'Pedido por', o: 'Quem pediu a agenda futura (proprietário no Conecta).', f: CON2, c: '“GP” quando foi o GP do projeto; senão, o nome. Passe o mouse para ver todos com as horas.' });
  def(ag2 + 'Situação', { t: 'Situação', o: 'Se a agenda combina com o saldo e com o prazo.', f: CALC, c: 'Agenda futura sem saldo; Agenda futura acima do saldo; Sem agenda futura com saldo; Sem projeto no Conecta; Agenda depois do término; Agenda acaba antes do término; Agenda pedida por outra pessoa.', x: G['k:Agenda acima do saldo ou sem saldo'].x + ' ' + G['k:Agenda fora do prazo'].x });

  ['Projeto','Prior.','GP','Fase','Consumo','Saldo h','A faturar / atrasado','Próxima ação sugerida'].forEach(function (c) { def('Projetos do alerta|' + c, G['Fila de ação|' + c]); });
  def('Projetos do alerta|Outros alertas', { t: 'Outros alertas', o: 'Os demais alertas que o projeto dispara, além do que você clicou.', f: CALC, c: 'Etiquetas: vermelho = grave, amarelo = atenção, cinza = aviso.', x: REGRAS });
  G['c:Alertas mais frequentes'].c = 'Barras por alerta. Clique numa barra para abrir a lista dos projetos daquele alerta, com o botão para abrir a Fila de ação filtrada por ele.';
  window.GP_GLOSS = G;
})();
