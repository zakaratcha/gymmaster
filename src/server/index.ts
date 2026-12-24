import { isIPv6 } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';

import { DEFAULT_AUTH_SETTINGS } from './auth/authSettings.models.ts';
import { createApp, InvalidTrustProxyError } from './createApp.ts';
import { DatabaseService } from './db/database.service.ts';
import { findExposedDevTrainerEmails } from './db/devTrainers.ts';
import { migrate } from './db/migrate.ts';
import type { ServerConfig } from './serverConfig.models.ts';
import { parseServerConfig } from './serverConfig.utils.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.join(__dirname, '../client');

function readServerConfig(): ServerConfig {
  try {
    return parseServerConfig(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const config = readServerConfig();
if (!config.cookieSecure) {
  console.warn(
    'GYMMASTER_COOKIE_SECURE=false: cookie сессии без флага Secure. Только для локальной проверки по HTTP, не для публичной сети'
  );
}

const database = DatabaseService.open();
migrate(database);

const exposedDevTrainerEmails = await findExposedDevTrainerEmails(database);
if (exposedDevTrainerEmails.length > 0) {
  console.warn(
    `В БД есть активные dev-учётки с паролем changeme: ${exposedDevTrainerEmails.join(', ')}. ` +
      'Смените им пароль или заблокируйте их в разделе администрирования'
  );
}

async function createServerApp(): Promise<NestExpressApplication> {
  try {
    return await createApp({
      database,
      trustProxy: config.trustProxy.length > 0 ? config.trustProxy : undefined,
      authSettings: {
        ...DEFAULT_AUTH_SETTINGS,
        cookieSecure: config.cookieSecure,
        sessionTtlDays: config.sessionTtlDays
      },
      frontend: [
        express.static(clientDir, { index: false }),
        (_req, res) => {
          res.sendFile(path.join(clientDir, 'index.html'));
        }
      ]
    });
  } catch (error) {
    if (error instanceof InvalidTrustProxyError) {
      console.error(`Некорректная переменная окружения GYMMASTER_TRUST_PROXY: ${error.message}`);
    } else {
      console.error(error);
    }
    process.exit(1);
  }
}

const app = await createServerApp();

try {
  await app.listen(config.port, config.host);
} catch (error) {
  console.error(
    `Не удалось слушать ${config.host}:${config.port}: ${error instanceof Error ? error.message : String(error)}`
  );
  process.exit(1);
}

const host = isIPv6(config.host) ? `[${config.host}]` : config.host;
console.info(`GymMaster http://${host}:${config.port}`);
