// Cloudflare Workers entry point: route API requests to the existing Express app
// and serve the Vite SPA through the Workers Static Assets binding.
// @ts-expect-error This module is provided by the Cloudflare Workers runtime.
import { httpServerHandler } from 'cloudflare:node';
import { createApiApp } from '../src/server/app.ts';

interface WorkerEnv {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

const app = createApiApp();
app.listen(3000);
const expressHandler = httpServerHandler({ port: 3000 });

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const pathname = new URL(request.url).pathname;
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return expressHandler(request);
    }
    return env.ASSETS.fetch(request);
  },
};
