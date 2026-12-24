import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {
  createPosRuntime,
  dispatchPosMethod,
  resolveDefaultDbPaths,
  type PosRuntime,
} from './src/main/dispatcher';
import { startAutoBackup } from './src/main/auto-backup';
import { startAutoSync } from './src/main/auto-sync';
import { loadPublicCloudEnv } from './src/main/dev-env';

function posSqliteDevPlugin(): Plugin {
  let runtime: PosRuntime | null = null;

  return {
    name: 'pos-sqlite-dev-server',
    configureServer(server) {
      server.middlewares.use(
        '/api/pos-rpc',
        (req: IncomingMessage, res: ServerResponse, next: () => void) => {
          if (req.method !== 'POST') {
            next();
            return;
          }

          // Only this program's own screens may use the store, not another website open in the browser.
          const { origin, host } = req.headers;
          if (origin && origin !== `http://${host}`) {
            res.statusCode = 403;
            res.end();
            return;
          }

          if (!runtime) {
            loadPublicCloudEnv(process.cwd());
            const { dbPath, backupDir } = resolveDefaultDbPaths(process.cwd());
            runtime = createPosRuntime(dbPath, backupDir);
            startAutoSync(runtime);
            startAutoBackup(runtime, backupDir);
          }

          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString('utf8');
          });
          req.on('end', () => {
            void (async () => {
              try {
                const parsed = JSON.parse(body) as { method: string; args: unknown[] };
                const data = await dispatchPosMethod(runtime!, parsed.method, parsed.args ?? []);
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ ok: true, data }));
              } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ ok: false, error: message }));
              }
            })();
          });
        },
      );
    },
  };
}

/** Goes inside the built page, because the installed program opens it as a file, without headers. */
function contentPolicyPlugin(): Plugin {
  return {
    name: 'content-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content:
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
        },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  base: './',
  // The screens use no environment variables, and a database password kept in .env must never
  // reach them. On Windows, a file named .ENV also made Vite restart without end.
  envDir: false,
  plugins: [react(), tailwindcss(), posSqliteDevPlugin(), contentPolicyPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
    fs: {
      // Vite's own list plus the store's data, so the browser can never download either.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/pos-data/**', '*.db', '*.db-*'],
    },
  },
});

