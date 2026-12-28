# MaestrAI · Inteligência e Gestão de Resultados

## Publicação
- Página inicial: `index.html#cockpit`. O link `#visao` continua abrindo o diagnóstico original.
- Ponto de restauração: `restore/pre-maestrai-inteligencia-2026-12-27` (commit `5c069fbcc02252c91dbe50dd573426c85a40533a`). Para retroceder, reverta o merge desta atualização por PR ou restaure os arquivos desse commit. Não faça force-push em produção.
- Os arquivos de dados, cálculos existentes, autenticação, importações e fontes oficiais permanecem intactos. Novas telas leem o mesmo escopo autorizado.
- Tema claro/escuro armazenado no navegador.

## Decisões e ações
A interface tenta ler exclusivamente `maestrai_acoes` do Supabase existente. Se a relação não existe, oferece registro local por perfil/navegador, com indicação visível. Falhas de permissão e conexão não causam gravação oculta em outro lugar. O usuário pode exportar as ações visíveis em CSV. Ações locais não são enviadas automaticamente ao ativar o registro compartilhado. Não utilizar armazenamento local em equipamentos compartilhados ou inserir segredos/evidências confidenciais; prefira referência a um documento autorizado.

Para compartilhamento entre os GPs e liderança, o administrador do banco deve revisar e executar `docs/maestrai_acoes.sql` em ambiente de teste, verificar o esquema e as políticas de `projetos`, testar isolamento GP A × GP B, liderança, acesso bloqueado e acesso anônimo, e só então executar em produção. A migração cria uma tabela separada com RLS, sem tocar tabelas oficiais. **Não foi executada neste trabalho.** O cliente detecta a tabela no próximo acesso. Nenhum plano local é automaticamente migrado. 
Metas, custo-hora e capacidade informada são parâmetros locais, não oficiais. Não há notificações automáticas nem escrita no Salesforce ou Conecta.

## Regras e limitações
- Prioridade: mesmo ranking dos alertas oficiais; críticos seguem os códigos do indicador original. Exposição é a soma única do pendente informado em projetos ativos críticos, com faturamento travado no go-live ou com faturamento pendente em fechamento. Não representa perda, caixa garantido ou receita reconhecida.
- Índice de saúde: pesos iguais entre 3 a 5 dimensões calculáveis; dimensões sem base são N/D; risco crítico destacado separadamente. Não aprovado como indicador oficial.
- Histórico: fotos existentes de `snapshot_projetos` (últimos 110 dias); proxy de risco = consumo >100% ou saldo faturável <−100 h, distinto do score completo. Transições apenas em pares observados. Desaparecimento da foto não confirma recuperação. Comparação utiliza foto anterior ou igual à data-alvo. Mudança de fase para encerrado é observação, não data de encerramento.
- Faturamento: pendente por mês de término é proxy; valor reduzido entre fotos não prova emissão. Custo/margem direta estimados dependem de custo-hora hipotético e previsão EAC calculável; não são margem contábil. Não faturável não equivale necessariamente a custo de retrabalho.
- Pontualidade do go-live requer baseline e data efetiva. Backtest de ritmo compara erro retrospectivo em intervalos observados, não medição histórica de previsão de EAC armazenada.
- Capacidade: agenda visível por GP e mês, incluindo outras equipes quando autorizadas. Capacidade líquida informada por pessoa; não presume horas úteis, férias, disponibilidade global, equipe sem agenda ou conflitos intradiários. 
- Simulador: hipóteses isoladas de antecipação, redistribuição, redução de não faturáveis e pendente em pauta; não altera dados ou garante efeitos.
- Metas propostas são editáveis, não diretrizes oficiais da organização.
- Aprendizado: resultados/evidências de ações registradas por categoria; não atribui causalidade nem treina modelo com dados corporativos.
