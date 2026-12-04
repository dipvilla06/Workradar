import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function localDailySummaryApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'workradar-local-daily-summary-api',
    configureServer(server) {
      server.middlewares.use('/api/daily-summary', async (req, res, next) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const chunks: Buffer[] = [];
          let total = 0;
          for await (const chunk of req) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            total += buf.length;
            if (total > 8193) {
              res.statusCode = 413;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Request body too large' }));
              return;
            }
            chunks.push(buf);
          }
          const rawBody = Buffer.concat(chunks).toString('utf-8');
          const { handleDailySummaryRequest } = await import('./api/_summaryCore');
          const result = await handleDailySummaryRequest(rawBody, total, {
            env: {
              ...process.env,
              AI_SUMMARY_ENABLED: env.AI_SUMMARY_ENABLED ?? process.env.AI_SUMMARY_ENABLED,
              GEMINI_API_KEY: env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY,
              GEMINI_MODEL: env.GEMINI_MODEL ?? process.env.GEMINI_MODEL,
            },
            clientIp: req.socket?.remoteAddress ?? '127.0.0.1',
          });
          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(result.body));
        } catch {
          next();
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), localDailySummaryApiPlugin(env)],
  };
});
