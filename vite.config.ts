import { defineConfig, type Plugin, type UserConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';

function localApiMiddlewarePlugin(): Plugin {
  return {
    name: 'digisisto-local-api',
    async configureServer(server) {
      loadEnv({ path: '.env.local', quiet: true });
      loadEnv({ path: '.env', quiet: true });
      const { dispatchApiRequest } = await import('./server/app');
      server.middlewares.use('/api', async (req, res) => {
        const originalUrl = req.originalUrl || req.url || '/api';
        req.url = originalUrl;
        await dispatchApiRequest(req, res);
      });
    },
    async configurePreviewServer(server) {
      loadEnv({ path: '.env.local', quiet: true });
      loadEnv({ path: '.env', quiet: true });
      const { dispatchApiRequest } = await import('./server/app');
      server.middlewares.use('/api', async (req, res) => {
        const originalUrl = req.originalUrl || req.url || '/api';
        req.url = originalUrl;
        await dispatchApiRequest(req, res);
      });
    },
  };
}

export default defineConfig(({ mode }): UserConfig => {
  const emitSourcemaps = mode === 'development';

  return {
    base: '/',
    plugins: [react(), tailwindcss(), localApiMiddlewarePlugin()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      sourcemap: emitSourcemaps ? 'inline' : false,
      minify: !emitSourcemaps,
    },
    server: {
      host: '0.0.0.0',
      port: Number(process.env.PORT || 8443),
    },
    preview: {
      host: '0.0.0.0',
      port: Number(process.env.PORT || 8443),
    },
  };
});
