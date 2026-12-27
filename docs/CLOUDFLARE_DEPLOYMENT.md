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


## Vercel + Cloudflare: variáveis e autenticação

O projecto é React/Vite + Express, não Next.js nem Auth.js. Por isso, não instalar `next-on-pages`, `@opennextjs/cloudflare`, `next-auth` ou adaptadores Prisma. A Vercel continua a usar `npm run build` e a função `api/index.ts`; o Cloudflare usa `wrangler.jsonc`, o Worker `cloudflare/worker.ts` e o binding de assets.

A persistência já usa `@neondatabase/serverless` com `drizzle-orm/neon-http`. Não usar `pg`, `postgres` TCP nem `drizzle-orm/node-postgres`. A ligação HTTP do Neon é partilhada pelas duas plataformas.

As rotas de autenticação usam tokens Bearer próprios, sem cookies de domínio e sem redireccionamentos OAuth. Assim, o token não está associado a `.vercel.app`, `.workers.dev`, `.pages.dev` ou domínio próprio: a interface chama a API da mesma origem. Não existe configuração Auth.js `trustHost` nem variável `AUTH_SECRET`; a chave efectiva deste projecto chama-se `AUTH_SESSION_SECRET`.

### Vercel — Production e Preview

- `DATABASE_URL`: URL PostgreSQL do Neon (Secret).
- `AUTH_SESSION_SECRET`: segredo aleatório independente, mínimo 32 bytes (Secret).
- `TICKET_SIGNING_SECRET`: segredo aleatório independente, mínimo 32 bytes (Secret).
- `APP_URL`: URL HTTPS canónico deste deployment; usado para callbacks de pagamento.
- `ADMIN_PASSCODE`: código Master, mínimo 16 caracteres (Secret).
- `ADMIN_EMAIL`: e-mail do administrador.
- `MCX_FRAME_TOKEN` e `MCX_CALLBACK_SECRET`: apenas quando as credenciais EMIS live estiverem disponíveis (Secrets).
- `MCX_ENTITY_CODE`: código de entidade EMIS; valor predefinido `00741`.
- `GEMINI_API_KEY`: apenas se as funcionalidades Gemini estiverem activas (Secret).

### Cloudflare Worker — Production

Criar como Secrets: `DATABASE_URL`, `AUTH_SESSION_SECRET`, `TICKET_SIGNING_SECRET`, `ADMIN_PASSCODE`, `MCX_FRAME_TOKEN`, `MCX_CALLBACK_SECRET` e `GEMINI_API_KEY` (as duas últimas apenas quando usadas). Criar como Variables: `APP_URL` com o domínio HTTPS canónico, `ADMIN_EMAIL`, `MCX_ENTITY_CODE=00741`, `NODE_ENV=production` e `REALIZA_RUNTIME=cloudflare-worker`.

O ficheiro `wrangler.jsonc` já declara `nodejs_compat` e aplica a flag ao Worker. Não é necessário definir `AUTH_SECRET`, `JWT_SECRET` ou credenciais Google/GitHub: não são usados pelo sistema actual. Nunca copiar valores de preview para Production.

### Cloudflare Preview

O preview usa `REALIZA_RUNTIME=cloudflare-worker-preview`, sem `DATABASE_URL`, e armazenamento em memória. Não usar contas ou pagamentos reais nesse ambiente. A flag `nodejs_compat` é herdada da configuração principal.
