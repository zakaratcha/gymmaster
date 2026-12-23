import { getBaseUrl } from '../../config/env';
import { defaultScenarioAddressHeaders } from '../auth/scenarioAddresses';

export type RawHttpRequest = {
  readonly baseUrl: string;
  readonly method: string;
  /** Путь с query, начиная с `/api`. */
  readonly path: string;
  /** Cookie запроса строкой `имя=значение`. */
  readonly cookie?: string;
  readonly headers?: Readonly<Record<string, string>>;
  /** Тело уходит как `JSON.stringify(body)`; без тела запрос уходит без `Content-Type`. */
  readonly body?: unknown;
  /** Тело строкой как есть, вместо `body`: например, битый JSON. */
  readonly rawBody?: string;
  /** Заменяет `Content-Type: application/json` тела. */
  readonly contentType?: string;
};

export type RawHttpResponse = {
  readonly status: number;
  readonly headers: Headers;
  /** Тело, прочитанное как строка; у 204 и `HEAD` — `''`. */
  readonly text: string;
};

/** Запрос сырым `fetch`: `api`-клиент приложения не отдаёт статус и заголовки успешного ответа. */
export async function sendRawRequest({
  baseUrl,
  method,
  path,
  cookie,
  headers,
  body,
  rawBody,
  contentType
}: RawHttpRequest): Promise<RawHttpResponse> {
  const payload = rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    redirect: 'manual',
    headers: {
      ...(baseUrl === getBaseUrl() && defaultScenarioAddressHeaders()),
      ...(payload !== undefined && { 'Content-Type': contentType ?? 'application/json' }),
      ...(cookie !== undefined && { Cookie: cookie }),
      ...headers
    },
    body: payload
  });

  return { status: response.status, headers: response.headers, text: await response.text() };
}
