import { isIPv6 } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';

import { CHANGE_PASSWORD_PATH } from './auth/authRoutes.ts';
import { configureSessionCookie } from './auth/sessionStore.ts';
import { findExposedDevTrainerEmails } from './db/devTrainers.ts';
import { migrate } from './db/migrate.ts';
import { acceptInvalidJsonBody } from './middleware/acceptInvalidJsonBody.ts';
import { apiRouter } from './routes.ts';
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
configureSessionCookie({ secure: config.cookieSecure });
if (!config.cookieSecure) {
  console.warn(
    'GYMMASTER_COOKIE_SECURE=false: cookie сессии без флага Secure. Только для локальной проверки по HTTP, не для публичной сети'
  );
}

await migrate();

const exposedDevTrainerEmails = await findExposedDevTrainerEmails();
if (exposedDevTrainerEmails.length > 0) {
  console.warn(
    `В БД есть активные dev-учётки с паролем changeme: ${exposedDevTrainerEmails.join(', ')}. ` +
      'Смените им пароль или заблокируйте их в разделе администрирования'
  );
}

const app = express();
app.disable('x-powered-by');
if (config.trustProxy.length > 0) {
  try {
    app.set('trust proxy', config.trustProxy);
  } catch (error) {
    console.error(
      `Некорректная переменная окружения GYMMASTER_TRUST_PROXY: ${error instanceof Error ? error.message : String(error)}`
    );
    process.exit(1);
  }
}
app.use(express.json({ type: ['application/json', 'application/merge-patch+json'] }));
app.use(`/api${CHANGE_PASSWORD_PATH}`, acceptInvalidJsonBody);
app.use(cookieParser());
app.use('/api', apiRouter);
app.use(express.static(clientDir, { index: false }));
app.use((_req, res) => {
  res.sendFile(path.join(clientDir, 'index.html'));
});

app.listen(config.port, config.host, error => {
  if (error !== undefined) {
    console.error(`Не удалось слушать ${config.host}:${config.port}: ${error.message}`);
    process.exit(1);
  }

  const host = isIPv6(config.host) ? `[${config.host}]` : config.host;
  console.info(`GymMaster http://${host}:${config.port}`);
});
