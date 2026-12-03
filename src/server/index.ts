import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';

import { CHANGE_PASSWORD_PATH } from './auth/authRoutes.ts';
import { findExposedDevTrainerEmails } from './db/devTrainers.ts';
import { migrate } from './db/migrate.ts';
import { acceptInvalidJsonBody } from './middleware/acceptInvalidJsonBody.ts';
import { apiRouter } from './routes.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.join(__dirname, '../client');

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
app.use(express.json({ type: ['application/json', 'application/merge-patch+json'] }));
app.use(`/api${CHANGE_PASSWORD_PATH}`, acceptInvalidJsonBody);
app.use(cookieParser());
app.use('/api', apiRouter);
app.use(express.static(clientDir, { index: false }));
app.use((_req, res) => {
  res.sendFile(path.join(clientDir, 'index.html'));
});

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
if (!Number.isInteger(port) || port < 1) {
  throw new Error('Invalid PORT environment variable.');
}

app.listen(port);
