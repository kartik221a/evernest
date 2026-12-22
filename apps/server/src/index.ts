import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ENV } from './env.js';
import { WorldRoom } from './rooms/WorldRoom.js';

const repoRoot = path.resolve(__dirname, '../../..');
const gameDist = path.resolve(repoRoot, 'apps/game/dist');

const app = express();
app.use(cors({ origin: true, credentials: false }));
app.use(express.json());

app.get('/api/setup.sql', (_req, res) => {
  const sqlPath = path.resolve(repoRoot, 'supabase/migrations/001_init.sql');
  if (fs.existsSync(sqlPath)) {
    res.type('text/plain').send(fs.readFileSync(sqlPath, 'utf8'));
  } else {
    res.status(404).type('text/plain').send('-- migration file not found');
  }
});

app.get('/healthz', (_req, res) => {
  res.json({ ok: true, service: 'evernest-server', time: new Date().toISOString() });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    supabaseConfigured: Boolean(ENV.SUPABASE_URL && ENV.SUPABASE_ANON_KEY),
    supabaseUrl: ENV.SUPABASE_URL || null,
  });
});

// Serve the built game client when it exists (single-service deployment).
if (fs.existsSync(gameDist)) {
  // The illustrated "How to Play" guide lives in the client's public/ folder.
  // Serve it explicitly (no trailing-slash redirect games) with no-store so the
  // guide itself always shows the latest copy.
  const guidePath = path.join(gameDist, 'how-to-play', 'index.html');
  app.get(['/how-to-play', '/how-to-play/'], (_req, res, next) => {
    if (!fs.existsSync(guidePath)) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(guidePath);
  });
  app.use(
    express.static(gameDist, {
      index: 'index.html',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-store');
        else if (filePath.endsWith('version.json')) res.setHeader('Cache-Control', 'no-store');
        else res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/matchmake') || req.path.startsWith('/api') || req.path.startsWith('/socket')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path.join(gameDist, 'index.html'));
  });
  console.log(`[server] serving game client from ${gameDist}`);
} else {
  app.get('/', (_req, res) => {
    res
      .status(200)
      .send('<h1>Evernest server is running</h1><p>Game client not built yet — run <code>npm run build:game</code>.</p>');
  });
}

const httpServer = http.createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
    pingInterval: 6000,
    pingMaxRetries: 6,
  }),
});

gameServer.define('world', WorldRoom).filterBy(['worldId']);

httpServer.listen(ENV.PORT, ENV.HOST, () => {
  console.log(`[server] Evernest server listening on http://${ENV.HOST}:${ENV.PORT}`);
  console.log(`[server] Supabase: ${ENV.SUPABASE_URL ? 'configured' : 'NOT configured'}`);
});

const shutdown = async () => {
  console.log('\n[server] shutting down…');
  await gameServer.gracefullyShutdown(true);
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
