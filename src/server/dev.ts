import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RequestHandler } from 'express';
import { createServer as createViteServer } from 'vite';

import type { AuthSettings } from './auth/authSettings.models.ts';
import { DEV_RATE_LIMIT_CONFIG } from './auth/rateLimit.models.ts';
import { createApp } from './createApp.ts';
import { DatabaseService } from './db/database.service.ts';
import { seedDevTrainers } from './db/devTrainers.ts';
import { migrate } from './db/migrate.ts';
import { parseSessionTtlDays } from './serverConfig.utils.ts';

/** Срок сессии проверяется первым, до открытия БД: с некорректным значением сервер не стартует. */
function readSessionTtlDays(): number {
  try {
    return parseSessionTtlDays(process.env.SESSION_TTL_DAYS);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const sessionTtlDays = readSessionTtlDays();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const authSettings: AuthSettings = {
  cookieSecure: false,
  sessionTtlDays,
  rateLimits: DEV_RATE_LIMIT_CONFIG,
  journalFilePath: path.join(root, 'data', 'dev-auth-journal.log')
};

const database = DatabaseService.open();
migrate(database);
await seedDevTrainers(database);

async function main(): Promise<void> {
  const vite = await createViteServer({
    configFile: path.join(root, 'vite.config.ts'),
    // Конфиг импортирует сам Node: при сборке во временный файл, который Vite удаляет, `node --watch` перезапускает сервер по кругу.
    configLoader: 'native',
    root,
    server: { middlewareMode: true },
    appType: 'spa'
  });

  const transformIndexHtml: RequestHandler = async (req, res, next) => {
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
  };

  const app = await createApp({
    database,
    trustProxy: 'loopback',
    frontend: [vite.middlewares, transformIndexHtml],
    authSettings
  });

  const port = Number.parseInt(process.env.PORT ?? '5173', 10);
  if (!Number.isInteger(port) || port < 1) {
    throw new Error('Invalid PORT environment variable.');
  }
  await app.listen(port);
  console.info(`dev http://127.0.0.1:${port}`);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
