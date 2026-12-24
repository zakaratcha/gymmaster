import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Body, Controller, Get, HttpException, Param, ParseIntPipe, Post, Res } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { RequestHandler, Response } from 'express';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from './auth/authContext.ts';
import { CurrentTrainer } from './auth/currentTrainer.decorator.ts';
import { Public } from './auth/public.decorator.ts';
import { ConflictError, NotFoundError, RateLimitedError, ValidationError } from './common/domainErrors.ts';
import { type ValidatorResult, validatorSchema } from './common/validatorSchema.ts';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-create-app-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

const NAME_REQUIRED_ERROR = 'Укажите имя';

type NameInput = { readonly name: string };

function validateNameInput(input: unknown): ValidatorResult<NameInput> {
  const name: unknown = typeof input === 'object' && input !== null ? Reflect.get(input, 'name') : undefined;
  if (typeof name !== 'string' || name.trim() === '') {
    return { ok: false, error: NAME_REQUIRED_ERROR };
  }

  return { ok: true, value: { name: name.trim() } };
}

@Public()
@Controller('test-errors')
class TestErrorsController {
  @Get('not-found')
  notFound(): never {
    throw new NotFoundError();
  }

  @Get('validation')
  validation(): never {
    throw new ValidationError('Неверное значение');
  }

  @Get('conflict')
  conflict(): never {
    throw new ConflictError('email_taken');
  }

  @Get('rate-limited')
  rateLimited(): never {
    throw new RateLimitedError('Слишком много попыток', 42);
  }

  @Get('http/:status')
  http(@Param('status', ParseIntPipe) status: number): never {
    throw new HttpException('internal detail', status);
  }

  @Get('plain')
  plain(): never {
    throw new Error('secret detail');
  }

  @Get('headers-sent')
  headersSent(@Res() res: Response): never {
    res.status(200).setHeader('Content-Type', 'text/plain');
    res.write('partial');
    throw new Error('after headers');
  }
}

@Controller('test-auth')
class TestAuthController {
  @Public()
  @Get('public')
  open(): { readonly ok: true } {
    return { ok: true };
  }

  @Get('private')
  closed(@CurrentTrainer() trainer: AuthContext): AuthContext {
    return trainer;
  }

  @Public()
  @Get('public-trainer')
  publicTrainer(@CurrentTrainer() trainer: AuthContext): AuthContext {
    return trainer;
  }

  @Public()
  @Post('validated')
  validated(@Body({ schema: validatorSchema(validateNameInput) }) body: NameInput): NameInput {
    return body;
  }
}

const frontendCalls: string[] = [];

const frontendHandler: RequestHandler = (req, res) => {
  frontendCalls.push(req.path);
  res.status(200).type('text/plain').send('frontend');
};

type Api = {
  readonly database: import('./db/database.service.ts').DatabaseService;
  readonly DatabaseService: typeof import('./db/database.service.ts').DatabaseService;
  readonly createApp: typeof import('./createApp.ts').createApp;
  readonly defaultAuthSettings: import('./auth/authSettings.models.ts').AuthSettings;
  readonly SESSION_COOKIE: string;
  issueTrainerSession(email: string): Promise<{ readonly trainerId: string; readonly token: string }>;
};

async function loadApi(): Promise<Api & { readonly app: NestExpressApplication }> {
  const { migrate } = await import('./db/migrate.ts');
  const { trainers } = await import('./db/schema.ts');
  const { DatabaseService } = await import('./db/database.service.ts');
  const { hashPassword } = await import('./auth/password.ts');
  const { DEFAULT_AUTH_SETTINGS } = await import('./auth/authSettings.models.ts');
  const { SESSION_COOKIE } = await import('./auth/sessionCookie.ts');
  const { SessionsService } = await import('./auth/sessions.service.ts');
  const { AppModule } = await import('./app.module.ts');
  const { configureApp, createApp, NEST_APP_OPTIONS } = await import('./createApp.ts');

  const database = DatabaseService.open();
  migrate(database);

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot({ database, authSettings: DEFAULT_AUTH_SETTINGS })],
    controllers: [TestErrorsController, TestAuthController]
  }).compile();
  const sessions = moduleRef.get(SessionsService, { strict: false });
  const app = moduleRef.createNestApplication<NestExpressApplication>(NEST_APP_OPTIONS);
  await configureApp(app, { frontend: [frontendHandler] });
  await app.listen(0, '127.0.0.1');

  return {
    app,
    database,
    DatabaseService,
    createApp,
    defaultAuthSettings: DEFAULT_AUTH_SETTINGS,
    SESSION_COOKIE,
    async issueTrainerSession(email) {
      const trainerId = randomUUID();
      const passwordHash = await hashPassword('secret-123');
      const now = new Date().toISOString();
      database.db
        .insert(trainers)
        .values({
          id: trainerId,
          email,
          password: passwordHash,
          status: 'active',
          admin: 0,
          createdAt: now,
          updatedAt: now
        })
        .run();
      const token = sessions.issue(trainerId, passwordHash);
      if (token === undefined) {
        throw new Error('Сессия не выдана');
      }
      return { trainerId, token };
    }
  };
}

describe('createApp', () => {
  let api: Awaited<ReturnType<typeof loadApi>>;
  let baseUrl = '';

  beforeAll(async () => {
    api = await loadApi();
    const { port } = api.app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await api.app.close();
    api.database.close();
    rmSync(dbDir, { recursive: true, force: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    frontendCalls.length = 0;
  });

  async function request(
    urlPath: string,
    init?: Parameters<typeof fetch>[1]
  ): Promise<{ status: number; headers: Headers; text: string }> {
    const response = await fetch(`${baseUrl}${urlPath}`, init);
    return { status: response.status, headers: response.headers, text: await response.text() };
  }

  describe('ApiExceptionFilter', () => {
    it.each([
      ['not-found', 404, { error: 'not_found' }],
      ['validation', 400, { error: 'Неверное значение' }],
      ['conflict', 409, { error: 'email_taken' }],
      ['rate-limited', 429, { error: 'Слишком много попыток' }]
    ])('DomainError %s → %i и тело ошибки', async (route, status, body) => {
      const response = await request(`/api/test-errors/${route}`);

      expect(response.status).toBe(status);
      expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(JSON.parse(response.text)).toEqual(body);
    });

    it('RateLimitedError ставит Retry-After', async () => {
      const response = await request('/api/test-errors/rate-limited');

      expect(response.headers.get('retry-after')).toBe('42');
    });

    it.each([
      [400, 'bad_request'],
      [403, 'forbidden'],
      [404, 'not_found'],
      [413, 'payload_too_large'],
      [415, 'unsupported_media_type']
    ])('HttpException %i → тот же статус и код %s', async (status, code) => {
      const response = await request(`/api/test-errors/http/${status}`);

      expect(response.status).toBe(status);
      expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(response.text).toBe(JSON.stringify({ error: code }));
    });

    it.each([
      ['HttpException 5xx', '/api/test-errors/http/503', 'internal detail'],
      ['обычная ошибка', '/api/test-errors/plain', 'secret detail']
    ])('%s → 500 без текста ошибки, ошибка со стеком в console.error', async (_name, urlPath, message) => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // ошибка не выводится в консоль тестов
      });

      const response = await request(urlPath);

      expect(response.status).toBe(500);
      expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(response.text).toBe('{"message":"internal_error"}');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      const logged: unknown = errorSpy.mock.calls[0]?.[0];
      expect(logged).toBeInstanceOf(Error);
      expect((logged as Error).message).toBe(message);
      expect((logged as Error).stack).toContain('    at ');
    });

    it('после отправленных заголовков ответ не переписывается, ошибка в console.error', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // ошибка не выводится в консоль тестов
      });

      const response = await request('/api/test-errors/headers-sent');

      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('text/plain');
      expect(response.text).toBe('partial');
      expect(errorSpy).toHaveBeenCalledWith(expect.objectContaining({ message: 'after headers' }));
    });
  });

  describe('AuthGuard', () => {
    it('открытый маршрут пропускает без входа', async () => {
      const response = await request('/api/test-auth/public');

      expect(response.status).toBe(200);
      expect(JSON.parse(response.text)).toEqual({ ok: true });
    });

    it('закрытый маршрут без cookie — 403 forbidden', async () => {
      const response = await request('/api/test-auth/private');

      expect(response.status).toBe(403);
      expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(response.text).toBe('{"error":"forbidden"}');
    });

    it('закрытый маршрут с неизвестной сессией — 403 forbidden', async () => {
      const response = await request('/api/test-auth/private', {
        headers: { Cookie: `${api.SESSION_COOKIE}=${randomUUID()}` }
      });

      expect(response.status).toBe(403);
      expect(response.text).toBe('{"error":"forbidden"}');
    });

    it('с сессией тренера @CurrentTrainer() отдаёт его AuthContext', async () => {
      const email = `create-app-${randomUUID()}@local`;
      const { trainerId, token } = await api.issueTrainerSession(email);

      const response = await request('/api/test-auth/private', {
        headers: { Cookie: `${api.SESSION_COOKIE}=${token}` }
      });

      expect(response.status).toBe(200);
      expect(JSON.parse(response.text)).toEqual({ trainerId, email, status: 'active', roles: ['trainer'] });
    });

    it('@CurrentTrainer() на маршруте с @Public() — 500 internal_error, ошибка в console.error', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // ошибка не выводится в консоль тестов
      });

      const response = await request('/api/test-auth/public-trainer');

      expect(response.status).toBe(500);
      expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(response.text).toBe('{"message":"internal_error"}');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0]?.[0]).toBeInstanceOf(Error);
    });
  });

  describe('валидация тела', () => {
    it('отказ валидатора — 400 с его текстом', async () => {
      const response = await request('/api/test-auth/validated', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: ' ' })
      });

      expect(response.status).toBe(400);
      expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(response.text).toBe(JSON.stringify({ error: NAME_REQUIRED_ERROR }));
    });

    it('с успехом обработчик получает value валидатора', async () => {
      const response = await request('/api/test-auth/validated', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '  Анна  ', extra: true })
      });

      expect(response.status).toBe(201);
      expect(JSON.parse(response.text)).toEqual({ name: 'Анна' });
    });

    it('форма urlencoded не разбирается', async () => {
      const response = await request('/api/test-auth/validated', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'name=Anna'
      });

      expect(response.status).toBe(400);
      expect(response.text).toBe(JSON.stringify({ error: NAME_REQUIRED_ERROR }));
    });
  });

  describe('frontend', () => {
    it('путь вне /api доходит до обработчика frontend', async () => {
      const response = await request('/clients/any');

      expect(response.status).toBe(200);
      expect(response.text).toBe('frontend');
      expect(frontendCalls).toEqual(['/clients/any']);
    });

    it('путь под /api до обработчика frontend не доходит', async () => {
      const response = await request('/api/test-auth/public');

      expect(response.status).toBe(200);
      expect(JSON.parse(response.text)).toEqual({ ok: true });
      expect(frontendCalls).toEqual([]);
    });
  });

  it('createApp работает на переданном DatabaseService, своего соединения не открывает и не закрывает его', async () => {
    const open = vi.spyOn(api.DatabaseService, 'open');

    const app = await api.createApp({ database: api.database, frontend: [], authSettings: api.defaultAuthSettings });
    try {
      expect(app.get(api.DatabaseService)).toBe(api.database);
    } finally {
      await app.close();
    }

    expect(open).not.toHaveBeenCalled();
    expect(api.database.sqlite.open).toBe(true);
  });
});
