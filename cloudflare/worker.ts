// Cloudflare Workers entry point: Express handles /api/* and Static Assets serve the SPA.
import { httpServerHandler } from 'cloudflare:node';
import { createApiApp } from '../src/server/app.ts';

interface WorkerEnv {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

type ExpressFetchHandler = (request: Request) => Response | Promise<Response>;

let expressHandler: ExpressFetchHandler | null = null;

try {
  const app = createApiApp();
  app.listen(3000);
  const handler = httpServerHandler({ port: 3000 });
  expressHandler = (request) => handler(request);
} catch (error) {
  // Keep the static site available when an API secret or database binding is missing.
  // API requests fail closed with JSON 503 instead of falling through to index.html.
  console.error('Realiza.ao API failed to initialise:', error);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      if (!expressHandler) {
        return Response.json(
          {
            ok: false,
            service: 'realiza.ao',
            error: 'API temporariamente indisponível. Verifique a configuração do servidor.',
          },
          {
            status: 503,
            headers: { 'Cache-Control': 'no-store' },
          },
        );
      }

      try {
        const response = await expressHandler(request);
        if (pathname.startsWith('/api/auth/')) {
          const headers = new Headers(response.headers);
          headers.set('Cache-Control', 'no-store');
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }
        return response;
      } catch (error) {
        console.error('Realiza.ao API request failed:', error);
        return Response.json(
          { ok: false, service: 'realiza.ao', error: 'Erro interno no servidor.' },
          { status: 500, headers: { 'Cache-Control': 'no-store' } },
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};
