import type { NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { Express, RequestHandler } from 'express';

import { AppModule } from './app.module.ts';
import type { AuthSettings } from './auth/authSettings.models.ts';
import { invalidJsonBody } from './common/invalidJsonBody.middleware.ts';
import type { DatabaseService } from './db/database.service.ts';

const API_PREFIX = 'api';

export const NEST_APP_OPTIONS = {
  bodyParser: false,
  abortOnError: false,
  logger: ['warn', 'error', 'fatal']
} as const satisfies NestApplicationOptions;

/** Слои HTTP вокруг Nest. */
export type ConfigureAppOptions = {
  /** Отдача фронтенда: запросы к `/api` до этих обработчиков не доходят. */
  readonly frontend: readonly RequestHandler[];
  /** Значение `trust proxy` Express; не задано — не ставится. */
  readonly trustProxy?: string | readonly string[];
};

export type CreateAppOptions = ConfigureAppOptions & {
  /** Соединение точки входа: приложение работает на нём и не закрывает его. */
  readonly database: DatabaseService;
  /** Настройки входа: `Secure` cookie, срок сессии, лимиты, файл журнала. */
  readonly authSettings: AuthSettings;
};

/** Значение `trust proxy`, которое отверг Express. */
export class InvalidTrustProxyError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = 'InvalidTrustProxyError';
  }
}

function isApiPath(path: string): boolean {
  const lowerPath = path.toLowerCase();
  return lowerPath === `/${API_PREFIX}` || lowerPath.startsWith(`/${API_PREFIX}/`);
}

function skipApi(handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    if (isApiPath(req.path)) {
      next();
      return;
    }

    return handler(req, res, next);
  };
}

/** Ставит слои приложения по порядку и вызывает `init()`. Общая часть прод-, dev-сервера и тестов. */
export async function configureApp(app: NestExpressApplication, options: ConfigureAppOptions): Promise<void> {
  const instance: Express = app.getHttpAdapter().getInstance();
  instance.disable('x-powered-by');
  if (options.trustProxy !== undefined) {
    try {
      // На самом экземпляре Express, а не через прокси Nest: тот печатает исключение со стеком.
      instance.set('trust proxy', options.trustProxy);
    } catch (error) {
      throw new InvalidTrustProxyError(error);
    }
  }

  app.useBodyParser('json', { type: ['application/json', 'application/merge-patch+json'] });
  app.use(invalidJsonBody);
  app.use(cookieParser());
  for (const handler of options.frontend) {
    app.use(skipApi(handler));
  }
  app.setGlobalPrefix(API_PREFIX);
  await app.init();
}

/** Настроенное, но не слушающее приложение. */
export async function createApp(options: CreateAppOptions): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot({ database: options.database, authSettings: options.authSettings }),
    NEST_APP_OPTIONS
  );
  await configureApp(app, options);
  return app;
}
