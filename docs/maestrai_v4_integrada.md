# MaestrAI V4 — Integrated Intelligence
## Navegação
Cinco áreas principais, 14 visões internas e Gestão de acessos separada, com a autenticação original:
- Visão Executiva: cockpit, metas e evolução, previsão, simulação.
- Gestão do Portfólio: diagnóstico, por GP, frentes, encerramento.
- Inteligência Financeira: análise financeira e faturável × não faturável.
- Pessoas e Capacidade: capacidade/alocações e agenda.
- Central de Decisões: fila oficial de prioridades e planos de ação.

Os hashes anteriores continuam válidos; o último submenu de cada área fica em memória durante a sessão. A barra compartilha os parâmetros originais de GP, fase e faixa. A agenda/capacidade utiliza GP e período, não fase/faixa; previsão e por GP preservam seus respectivos critérios originais. A busca abrange os projetos e telas atualmente autorizados; não cria permissões.

## Inteligência integrada
- Projeto 360°: acesso a partir de busca, cockpit, gráficos de dispersão, ranking/planos de ação e tabelas de projeto; ficha usa somente os campos e cruzamentos já autorizados. Dados ausentes são indicados como não informados; a agenda exige vínculo existente. Os botões 360° não alteram os valores textuais das tabelas exportáveis.
- Insights desde o último acesso: guarda somente a última data-base acessada por perfil no navegador. Compara fotos exatas quando presentes (histórico autorizado de aproximadamente 110 dias). Sem duas cargas diferentes, informa a indisponibilidade. Novos riscos/recuperações são proxies de consumo >100% ou saldo <−100 h, não o indicador completo de risco. Apenas projetos ativos nas duas fotos, com dados conhecidos, são comparados; encerramentos observados são transições disponíveis. Não distingue atualizações no mesmo dia.
- Perspectivas CEO/Diretoria/GPP/GP: atalhos personalizados de leitura, não roles ou níveis adicionais de acesso. Perfil GP permanece restrito a seus dados.
- Modo reunião amplia o conteúdo ocultando a navegação lateral, com saída no topo e Escape. Os temas claro/escuro permanecem.
- Favoritos de telas/projetos e perspectiva são preferências locais, segregadas pela identidade do perfil. Ctrl/Cmd+K abre a busca.
- Mapa de risco usa regras originais de criticidade, agrupado por GP e fase; clique permite inspecionar os projetos. Mapa de capacidade usa até seis meses e 12 maiores cargas visíveis; percentuais exigem capacidade líquida informada. Quando ausente, exibe horas e N/D. Não implica disponibilidade global.
- Aprendizado: categorias recorrentes e evidências de ações concluídas do recorte. Não presume causalidade, nem utiliza IA generativa para inventar recomendações.

## Integridade
Não altera as tabelas, integrações, regras de negócio, autorização, dados/rotinas de carga nem fontes oficiais. Os gráficos originais continuam disponíveis; os dois gráficos de dispersão agora abrem o projeto exato (fallback para a fila). O registro compartilhado V3 ainda depende da migração separada docs/maestrai_acoes.sql; sem ela, ações, metas, custos, capacidade e favoritos permanecem no navegador (ações locais não sincronizam). Valide com os perfis autenticados antes de utilizar o portal em comitê.

## Validação
- node tests/intelligence.test.js
- node tests/ui-smoke.test.js
- node tests/integrated.test.js
- node tests/integrated-ui.test.js
- Opcional: node tests/integrated-browser.test.js — exige Playwright e Chromium disponível; o servidor local usa dados fictícios, desativa Supabase/auth apenas na fixture de teste. Não altera a produção.
