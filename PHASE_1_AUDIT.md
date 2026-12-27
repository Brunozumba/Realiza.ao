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
- [ ] CRUD de eventos/lotes e permissões de organizador persistidos em Neon.
- [ ] Preço e stock são calculados/reservados exclusivamente no servidor.
- [ ] Pagamento sandbox só existe em preview/local e nunca em produção.
- [ ] Pagamento EMIS real testado com callback assinado e reconciliação.
- [ ] Bilhetes emitidos no servidor, ligados a uma encomenda/conta e recuperáveis noutro dispositivo.
- [ ] Check-in QR atómico, persistente e resistente a reutilização.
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
