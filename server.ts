import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '1mb' }));

// Zero-cost health endpoint — confirms no paid AI keys or external billing are required
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    aiReady: true,
    mode: 'zero-cost-local',
    paidApisEnabled: false,
  });
});

// Explicitly block any legacy paid AI routes so accidental costs can never happen
const DISABLED_PAID_ROUTES = [
  '/api/chat',
  '/api/transcribe',
  '/api/tts',
  '/api/tts-dialogue',
  '/api/analyze-speech',
  '/api/lookup-word',
  '/api/evaluate-sentence',
  '/api/weekly-report',
  '/api/generate-challenge',
];

for (const route of DISABLED_PAID_ROUTES) {
  app.post(route, (_req: Request, res: Response) => {
    res.status(410).json({
      error: 'Disabled to guarantee €0 cost. Fluent Lab runs all learning, voice, and coaching locally in your browser.',
      code: 'ZERO_COST_MODE',
    });
  });
}

// Vite dev middleware or static dist serving (also deployable free to Cloudflare Pages / static host)
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fluent Lab zero-cost server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Fluent Lab server:', err);
  process.exit(1);
});
