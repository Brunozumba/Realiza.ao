# Realiza.ao — Auditoria e critérios de conclusão da Fase 1

## Âmbito desta fase

A Fase 1 só fica concluída quando o produto existente estiver seguro, com persistência real, fluxos financeiros íntegros, validação de bilhetes funcional, autenticação recuperável e testes reproduzíveis. Não iniciar novas funcionalidades enquanto algum bloqueador desta lista estiver aberto.

## Implementado nesta branch

- Bloqueio da simulação de pagamentos em produção. A simulação só pode ser activada fora de produção com `MCX_SANDBOX_ENABLED=true`.
- Bloqueio de novas cobranças quando não existe gateway live nem sandbox explicitamente autorizado.
- Segredos de sessão e assinatura de bilhetes deixam de usar valores aleatórios em produção. A inicialização de produção exige `AUTH_SESSION_SECRET` e `TICKET_SIGNING_SECRET` com pelo menos 32 bytes.
- Inicialização de produção exige Neon, credenciais EMIS, segredo de callback e `APP_URL` HTTPS.
- Webhook EMIS deixa de alterar transacções que já não estejam em estado `PENDING`.
- Exemplo de variáveis de ambiente actualizado.
- Pipeline GitHub Actions adicionado para executar verificação TypeScript e build.

## Bloqueadores encontrados no código actual

### P0 — Integridade financeira e segurança

1. O endpoint de iniciação recebe do browser preço, quantidade, nome do evento e lote. O servidor não consulta um catálogo/inventário autoritativo nem reserva stock. Um cliente pode adulterar o preço ou comprar além da capacidade.
2. A transacção e os bilhetes são persistidos no servidor, mas o checkout e a carteira do utilizador são parcialmente montados no browser. É necessário consolidar a emissão, associação à conta e reconciliação no servidor.
3. O endpoint de verificação QR valida a assinatura criptográfica, mas não consome o bilhete nem regista check-in. Um QR válido pode ser reutilizado em entradas diferentes.
4. O fluxo EMIS live ainda precisa de validação de ponta a ponta com credenciais e documentação de integração oficiais. A presença de um WebFrame não comprova liquidação real.
5. A configuração de produção deve ser concluída com segredos e credenciais reais antes de aceitar pagamentos.

### P1 — Persistência e autenticação

1. Eventos, revendas, custódia, bilhetes, encomendas, carrinho, favoritos e campanhas são carregados/guardados em `localStorage` no `src/App.tsx`. Não são dados partilhados e podem desaparecer com limpeza do browser.
2. O store tem fallback em memória quando `DATABASE_URL` não existe. Em produção, isso não é aceitável; a branch passa agora a exigir Neon no arranque.
3. Não existe fluxo de recuperação/redefinição de palavra-passe no conjunto de rotas de autenticação inspeccionado.
4. Falta uma API autenticada para o utilizador consultar a carteira e o histórico de compras a partir da base de dados.
5. O checkout não exige sessão autenticada; a associação segura dos bilhetes à conta do comprador precisa de uma regra explícita e validada.

### P1 — Gestão de eventos e operações

1. Os ecrãs de gestão usam estado local para dados centrais; falta CRUD de eventos/lotes no backend e persistência Neon.
2. O painel de organizador precisa de isolamento por proprietário/organizador aplicado no servidor, não apenas na interface.
3. Falta um fluxo transaccional de reserva/libertação de stock para evitar overselling em compras concorrentes.
4. A revenda e o livro de custódia são mantidos localmente; falta um ledger persistente e reconciliação de pagamentos/libertações.
5. Falta registo persistente de check-ins e política de idempotência para scanners offline/online.

### P2 — Qualidade e publicação

1. Não havia pipeline de validação; foi adicionado CI com type-check e build.
2. A execução efectiva de CI e o resultado do build de preview ainda têm de ser confirmados.
3. O projecto Vercel e a base Neon foram provisionados, mas a ligação por variáveis de ambiente ainda não está concluída.
4. Falta configurar o domínio final e rever a protecção de preview/produção.
5. Faltam testes automatizados de autenticação, RBAC, pagamentos, webhooks, emissão/validação QR, concorrência de stock e persistência.

## Variáveis de ambiente de produção obrigatórias

- `DATABASE_URL`
- `AUTH_SESSION_SECRET` (mínimo 32 bytes aleatórios)
- `TICKET_SIGNING_SECRET` (mínimo 32 bytes aleatórios e independente do segredo de sessão)
- `MCX_FRAME_TOKEN`
- `MCX_CALLBACK_SECRET`
- `APP_URL` (URL HTTPS definitiva)
- `MCX_ENTITY_CODE`

Não colocar valores reais no Git, em issues ou em mensagens públicas. Guardar segredos apenas no gestor de variáveis da Vercel.

## Critérios para fechar a Fase 1

- [x] CI passa: TypeScript e build (run GitHub Actions 52111765444, após corrigir conflito esbuild/Vite).
- [ ] Neon ligado ao projecto Vercel; migrações/tabelas verificadas.
- [ ] Produção inicia sem fallback em memória e sem segredos efémeros.
- [ ] Registo, login, logout, sessão, suspensão e recuperação de palavra-passe testados.
- [x] CRUD de eventos persistido em Neon; organizadores só podem alterar/remover eventos que criaram; capacidade não pode ficar abaixo de vendidos/reservados.
- [x] Preço oficial e stock inicial são obtidos do catálogo no servidor; reservas concorrentes usam função SQL atómica. Catálogo agora tem CRUD Neon e ownership de organizador.
- [x] Sandbox bloqueado em produção e também quando o gateway live está configurado; ambiente preview protegido por SSO.
- [ ] Pagamento EMIS real testado com callback assinado e reconciliação.
- [ ] Bilhetes emitidos no servidor, ligados a uma encomenda/conta e recuperáveis noutro dispositivo.
- [x] Check-in QR autenticado, com assinatura verificada no servidor, registo persistente e chave única por bilhete para bloquear reutilização.
- [ ] Revenda/custódia com ledger persistente e operações idempotentes.
- [ ] Testes automatizados e regressão funcional aprovados.
- [ ] Auditoria de segredos e permissões concluída.
- [ ] Deploy de produção só depois de todos os itens anteriores passarem.

## Regra de avanço

Nenhuma fase seguinte deve começar enquanto existir qualquer caixa por marcar nesta lista.


## Estado da execução em 27-12-2026

- GitHub Actions: type-check e build passaram na branch `hardening/phase-1-completion`.
- A primeira instalação falhou por conflito de peer dependency entre Vite 8 e esbuild 0.25; a dependência foi actualizada para esbuild 0.28.2 e o run seguinte passou.
- A primeira tentativa de deploy Vercel falhou durante `npm install` pelo mesmo conflito. O código foi corrigido depois, mas a Vercel recusou novas tentativas pela quota de 100 operações de deploy/API no período de 24 horas. Não existe deploy READY nesta fase.
- A base Neon `realiza-ao` foi criada em `aws-eu-central-1`, mas ainda não foi ligada ao projecto Vercel através de `DATABASE_URL`.
- O projecto Vercel `realiza-ao` foi criado e aponta para `Brunozumba/Realiza.ao`; ainda não tem domínio final configurado.
- Nenhum pagamento real foi executado nem deve ser aceite antes de configurar as credenciais EMIS e validar o callback oficial.


## Actualização técnica — 27-12-2026 (trabalho adicional)

### Implementado na branch

- Neon criado na região `aws-eu-central-1`; tabelas centrais confirmadas por consulta SQL.
- Credencial da role PostgreSQL foi rodada; a nova `DATABASE_URL` foi actualizada na Vercel como variável sensível. Não foi guardada no Git.
- `AUTH_SESSION_SECRET` e `TICKET_SIGNING_SECRET` independentes foram definidos como variáveis sensíveis em todos os ambientes.
- Projecto Vercel alinhado com Node.js 22.x e região de funções `fra1`; protecção SSO de deployments mantida.
- Catálogo de eventos passa a ter registos Neon e endpoints públicos de leitura e endpoints autenticados de criação, edição e remoção.
- Organizador só pode alterar ou remover eventos de que é proprietário; staff/admin precisam da permissão `manage_events`.
- Alterações de lotes sincronizam preço e capacidade com `event_inventory`; não permitem capacidade inferior ao stock vendido/reservado.
- Checkout deixou de aceitar preço, nome ou metadados de evento enviados pelo browser como autoridade. O servidor consulta o evento/lote persistido.
- Revenda é recusada no checkout até existir inventário de revenda e custódia persistidos; é preferível bloquear a cobrar valores adulteráveis.
- Reserva de stock feita por função PostgreSQL, com actualização concorrente atómica; liquidação confirma stock e recusa/expiração libertam reserva.
- Transacção é gravada antes de contactar EMIS para evitar perder callbacks rápidos.
- Check-in agora exige sessão de equipa, valida HMAC e regista consumo na tabela `ticket_checkins` com chave única por bilhete.
- A carteira do scanner consulta o servidor, não depende de o bilhete existir no `localStorage` do dispositivo.
- O primeiro acesso Master por claim pública foi bloqueado em produção: a Vercel exige `ADMIN_PASSCODE` com pelo menos 16 caracteres.
- Estado do gateway é apresentado como indisponível quando não há gateway live nem sandbox activo.

### Testes e validações

- GitHub Actions run `52113379866`: instalação, TypeScript e build passaram na branch `hardening/phase-1-completion`.
- Neon: 12 tabelas confirmadas, incluindo `event_records`, `event_inventory`, `inventory_reservations` e `ticket_checkins`.
- Neon: funções `reserve_ticket_inventory`, `release_ticket_inventory` e `settle_ticket_inventory` criadas e visíveis no catálogo de funções.
- Vercel: variáveis sensíveis `DATABASE_URL`, `AUTH_SESSION_SECRET`, `TICKET_SIGNING_SECRET` verificadas; `MCX_SANDBOX_ENABLED=true) apenas em preview/desenvolvimento.
- Vercel: deployment de preview não pôde ser criado. A API devolveu limite de 100 deployments por dia e exige aguardar 24 horas ou resolver o requisito de billing/plan. Não há deploy READY nem teste HTTP real da aplicação.

### Pendências ainda abertas — bloqueiam o fecho

1. Recuperação de palavra-passe não implementada. Requer fornecedor de e-mail/SMS e credenciais de envio; não vou simular entrega.
2. Eventos já persistem, mas campanhas, revenda, custódia/escrow, carrinho, favoritos, bilhetes e histórico de compras continuam parcialmente dependentes de `localStorage`. Falta persistência e sincronização multi-dispositivo desses módulos.
3. A carteira/histórico do comprador ainda não tem endpoint completo de consulta autenticada por conta.
4. Check-in regista o consumo no servidor; o histórico visível no painel ainda precisa de ser carregado da tabela `ticket_checkins` em vez de apenas do cache local.
5. A revenda está deliberadamente bloqueada no checkout até o ledger de propriedade, reserva, pagamento e custódia ser persistente.
6. Não foi executado teste funcional de compra sandbox, concorrência de stock, callback EMIS ou QR em ambiente Vercel porque não há deployment activo.
7. Integração EMIS real continua sem credenciais oficiais `MCX_FRAME_TOKEN` e `MCX_CALLBACK_SECRET`; não é possível validar liquidação real.
8. Produção exige definir `ADMIN_EMAIL`, `ADMIN_PASSCODE` (mínimo 16 caracteres), credenciais EMIS e `APP_URL` definitivo na Vercel.
9. Auditoria de dependências concluída sem vulnerabilidades (0 info/low/moderate/high/critical após remover Drizzle Kit não utilizado); testes smoke de API foram adicionados ao CI, mas cenários de integração com Neon/EMIS ainda faltam.
10. Deploy de preview/produção está bloqueado pelo limite diário de deployments da Vercel; a última tentativa devolveu `api-deployments-free-per-day` e `retryAfter=86400`.

### Regra de conclusão

A Fase 1 continua aberta. Não fazer merge para `main`, não activar pagamentos reais e não iniciar qualquer fase seguinte até fechar todos os pontos acima e executar os testes funcionais num deployment protegido.


### Validação de qualidade adicional

- GitHub Actions run `52113810521`: Dependency security audit, TypeScript e build passaram.
- Auditoria npm: zero vulnerabilidades reportadas após remoção de `drizzle-kit` e respectivo ficheiro de configuração, que não eram usados pelo runtime.
- Histórico de check-in: consulta persistente via Neon e endpoint autenticado adicionados; a UI carrega os registos quando a equipa inicia sessão. A validação end-to-end depende de deployment, ainda bloqueado pela quota Vercel.


### Campanhas promocionais

- Store e endpoints Neon implementados.
- Dados iniciais partilhados entre frontend/backend e semeados na primeira inicialização.
- UI passa a ler campanhas do servidor e a persistir operações administrativas no Neon.
- Validação funcional aguarda deployment protegido.


### Testes automatizados adicionados

- `tests/api.test.ts` cobre health/readiness, catálogo público de eventos, campanhas activas, bloqueio de pagamento sem gateway e autenticação obrigatória no check-in.
- Workflow CI passa a executar `npm test` além da auditoria de dependências, TypeScript e build.
- Estes são testes smoke com armazenamento em memória; não substituem testes integrados com Neon, concorrência real, EMIS ou scanners em dispositivos.


- GitHub Actions run `52114381657`: Dependency audit, TypeScript, API smoke tests e build de produção passaram todos.


## Revalidação adicional — 27-12-2026

### Correcções aplicadas nesta revisão

- Removido o ficheiro `bun.lock`, que estava desactualizado relativamente ao `package.json` e mantinha versões antigas de `esbuild` e `drizzle-kit`. A Vercel estava a detectar esse lockfile e a instalação falhava com conflito ERESOLVE. A instalação passa a resolver as dependências a partir do `package.json`.
- Corrigida a delimitação SQL das três funções PL/pgSQL no bootstrap Neon: os corpos usam agora delimitadores dollar-quoted válidos (`$$`).
- O endpoint `/api/health` passa a devolver HTTP 503 num deployment Vercel sem `DATABASE_URL`, em vez de apresentar o fallback em memória como se fosse uma instância pronta.

### Estado confirmado nesta revisão

- Neon: projecto `realiza-ao`, região `aws-eu-central-1`, branch principal pronta.
- Neon: 14 tabelas públicas confirmadas, incluindo utilizadores, transacções, eventos, inventário, reservas, check-ins e campanhas.
- Neon: três funções de inventário confirmadas no catálogo PostgreSQL (`reserve_ticket_inventory`, `release_ticket_inventory`, `settle_ticket_inventory`); as definições actualmente instaladas foram lidas e confirmadas.
- Vercel: projecto `realiza-ao`, Node.js 22.x, região de funções `fra1`, protecção SSO activa.
- Vercel: variáveis sensíveis `DATABASE_URL`, `AUTH_SESSION_SECRET` e `TICKET_SIGNING_SECRET` existem no projecto. Os valores secretos não foram lidos nem expostos.
- Vercel: a listagem consultada ainda não mostra `ADMIN_PASSCODE`, `MCX_FRAME_TOKEN`, `MCX_CALLBACK_SECRET` nem `MCX_ENTITY_CODE`; a integração EMIS live e o acesso administrativo de produção não estão prontos.
- GitHub Actions run `52116219804` foi iniciado para validar as correcções desta revisão; resultado ainda pendente no momento da actualização.

### Pendências que continuam a bloquear a Fase 1

- Recuperação de palavra-passe: falta implementar o fluxo completo e configurar um fornecedor de entrega (e-mail ou SMS), com credenciais e remetente válidos.
- Carteira/histórico multi-dispositivo: falta associação segura de encomendas e bilhetes a uma conta autenticada, com endpoints próprios e testes de autorização.
- Carrinho e favoritos: continuam locais ao browser e precisam de persistência associada à conta.
- Revenda e custódia: continuam bloqueadas; não existe ainda ledger persistente e fluxo financeiro idempotente para transferir propriedade, receber pagamento e libertar fundos.
- Testes reais de pagamento e callback EMIS: aguardam credenciais oficiais e deployment de preview protegido.
- Testes de integração Neon no runtime Vercel, fluxos completos de comprador/organizador/admin e scanner físico: pendentes.
- Deploy: os deployments consultados continuam em estado ERROR. A quota da Vercel impediu uma nova publicação nesta revisão; é necessário aguardar a reposição ou resolver o limite através da conta/plano.
- Auditoria final de segredos, permissões e regressão funcional: por concluir.

A Fase 1 permanece ABERTA. Não fazer merge para `main`, não activar pagamentos live e não iniciar a Fase 2 até todos os bloqueadores serem implementados e validados.
