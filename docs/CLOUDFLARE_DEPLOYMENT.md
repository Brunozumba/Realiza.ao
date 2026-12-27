# Publicação do Realiza.ao no Cloudflare Workers

## Arquitectura

- React/Vite compila a interface para `dist/`.
- O Cloudflare Worker encaminha `/api/*` para a aplicação Express existente.
- O mesmo Worker serve os ficheiros estáticos e o fallback SPA através do binding `ASSETS`.
- PostgreSQL continua no Neon. Não criar uma segunda base de dados para esta migração.

## Configuração obrigatória no Cloudflare

Definir estes segredos no Worker `realiza` (Dashboard → Workers & Pages → Settings → Variables and Secrets), ou através do Wrangler:

```sh
npx wrangler secret put DATABASE_URL
npx wrangler secret put AUTH_SESSION_SECRET
npx wrangler secret put TICKET_SIGNING_SECRET
```

Os dois segredos de assinatura devem ser valores aleatórios independentes, com pelo menos 32 bytes cada. Nunca os guardar no GitHub nem no código do frontend. Os valores fixos definidos em `previews.vars` são exclusivamente chaves públicas de teste para builds isolados; não são usados em produção e nunca devem ser reutilizados como segredos reais.

Para activar a conta administrativa Master, configurar também:

```sh
npx wrangler secret put ADMIN_PASSCODE
npx wrangler secret put ADMIN_EMAIL
```

O código de acesso Master deve ter pelo menos 16 caracteres. Em produção, a configuração inicial pública do administrador fica bloqueada se este segredo não existir.

Para pagamentos EMIS live, configurar apenas quando as credenciais oficiais estiverem disponíveis:

```sh
npx wrangler secret put MCX_FRAME_TOKEN
npx wrangler secret put MCX_CALLBACK_SECRET
```

Configurar ainda `APP_URL=https://realiza.ao` e `MCX_ENTITY_CODE` nas variáveis do Worker. Sem credenciais EMIS, a aplicação pode funcionar e permitir registo/login, mas os pagamentos devem permanecer indisponíveis (fail-closed).

## Ambiente de pré-visualização

Os previews usam `REALIZA_RUNTIME=cloudflare-worker-preview`, `NODE_ENV=development` e armazenamento em memória. As chaves de assinatura de preview são valores públicos de teste, sem ligação ao Neon nem aos dados de produção. Não usar previews para contas, pagamentos ou dados reais.

## Desenvolvimento e publicação

```sh
npm install
npm test
npm run lint
npm run build
npx wrangler deploy --dry-run
npx wrangler deploy
```

O `wrangler.jsonc` define o nome do Worker, o ponto de entrada, a compatibilidade Node.js, os assets SPA e o encaminhamento de `/api/*`.

## Verificações pós-deploy

1. Abrir `https://realiza.ao-app.workers.dev/api/health` e confirmar HTTP 200 com `database: neon`.
2. Criar uma conta de teste e confirmar HTTP 201 em `POST /api/auth/register`.
3. Entrar com essa conta e confirmar HTTP 200 em `POST /api/auth/login`.
4. Confirmar que o utilizador continua na tabela `users` do Neon após novo pedido.
5. Confirmar que `/api/*` não é servido como HTML SPA e que as rotas públicas do frontend continuam a funcionar.

## Autenticação

O fluxo mantém registo e login simples. Não usa Resend, verificação de e-mail/SMS nem autenticação de dois factores.
