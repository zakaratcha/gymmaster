import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';

import { configureAuthJournal } from './auth/authJournal.ts';
import { CHANGE_PASSWORD_PATH } from './auth/authRoutes.ts';
import { DEV_RATE_LIMIT_CONFIG } from './auth/rateLimit.models.ts';
import { configureRateLimits } from './auth/rateLimits.ts';
import { configureSessionCookie } from './auth/sessionStore.ts';
import { seedDevTrainers } from './db/devTrainers.ts';
import { migrate } from './db/migrate.ts';
import { acceptInvalidJsonBody } from './middleware/acceptInvalidJsonBody.ts';
import { apiRouter } from './routes.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

migrate();
await seedDevTrainers();

async function main(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  configureRateLimits(DEV_RATE_LIMIT_CONFIG);
  configureSessionCookie({ secure: false });
  configureAuthJournal({ filePath: path.join(root, 'data', 'dev-auth-journal.log') });
  app.use(express.json({ type: ['application/json', 'application/merge-patch+json'] }));
  app.use(`/api${CHANGE_PASSWORD_PATH}`, acceptInvalidJsonBody);
  app.use(cookieParser());
  app.use('/api', apiRouter);

  const vite = await createViteServer({
    configFile: path.join(root, 'vite.config.ts'),
    // Конфиг импортирует сам Node: при сборке во временный файл, который Vite удаляет, `node --watch` перезапускает сервер по кругу.
    configLoader: 'native',
    root,
    server: { middlewareMode: true },
    appType: 'spa'
  });

  app.use(vite.middlewares);

  app.use(async (req, res, next) => {
    if (req.method !== 'GET' || res.writableEnded || req.accepts('html') === false) {
      next();
      return;
    }
    try {
      const url = req.originalUrl;
      const template = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
      const html = await vite.transformIndexHtml(url, template);
      res.status(200).setHeader('Content-Type', 'text/html').end(html);
    } catch (error) {
      next(error);
    }
  });

  const port = Number.parseInt(process.env.PORT ?? '5173', 10);
  if (!Number.isInteger(port) || port < 1) {
    throw new Error('Invalid PORT environment variable.');
  }
  app.listen(port, () => {
    console.info(`dev http://127.0.0.1:${port}`);
  });
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
