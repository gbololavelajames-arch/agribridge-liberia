import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { resetPool } from './src/db/index.ts';
import { runAdditiveMigrationsAndSeed, type DbStatus } from './src/db/migrate.ts';
import { createApiRouter } from './src/server/routes.ts';

import { isJwtSecretConfigured } from './src/server/authMiddleware.ts';

dotenv.config();

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const missingSecrets: string[] = [];
  if (!process.env.DATABASE_URL?.trim()) missingSecrets.push('DATABASE_URL');
  if (!isJwtSecretConfigured()) missingSecrets.push('JWT_SECRET (16+ chars)');
  if (isProd && !process.env.ADMIN_SETUP_CODE?.trim()) {
    missingSecrets.push('ADMIN_SETUP_CODE');
  }

  if (missingSecrets.length > 0) {
    const msg = `[AgriBridge] Configuration failure: missing required environment secret(s): ${missingSecrets.join(', ')}.`;
    if (isProd) {
      console.error(msg);
      process.exit(1);
    } else {
      console.warn(msg);
    }
  }

  const app = express();
  const PORT = 3000;

  let currentDbStatus: DbStatus = await runAdditiveMigrationsAndSeed();
  if (currentDbStatus.connected) {
    console.log(
      `[AgriBridge] Neon PostgreSQL verified (${currentDbStatus.tablesCount} tables, ${currentDbStatus.countiesCount} counties, ${currentDbStatus.rolesCount} roles).`
    );
  } else {
    console.warn(`[AgriBridge] Database status: ${currentDbStatus.error ?? 'Not configured'}`);
  }

  async function refreshDbStatus(): Promise<DbStatus> {
    dotenv.config({ override: true });
    if (!currentDbStatus.connected) {
      await resetPool();
    }
    currentDbStatus = await runAdditiveMigrationsAndSeed();
    return currentDbStatus;
  }

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '3mb' }));
  app.use(cookieParser());

  app.use('/api', createApiRouter(() => currentDbStatus, refreshDbStatus));

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[AgriBridge Liberia] Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[AgriBridge] Fatal startup error:', err);
  process.exit(1);
});
