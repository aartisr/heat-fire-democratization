import { getRequestListener } from '@hono/node-server';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createApiApp } from './src/server/app.ts';
import { DuckDBSpatialRepository } from './src/server/adapters/duckdb-spatial.repository.ts';

dotenv.config();

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';
const apiApp = createApiApp(new DuckDBSpatialRepository());

async function startServer() {
  const app = express();
  const honoListener = getRequestListener(apiApp.fetch);

  app.use((req, res, next) => {
    if (req.url === '/api' || req.url.startsWith('/api/')) {
      void honoListener(req, res);
      return;
    }
    next();
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Urban Heat Commons listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
