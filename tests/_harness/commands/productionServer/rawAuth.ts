const SESSION_COOKIE = 'gm_session';

export type RawAuthResponse = {
  readonly status: number;
  /** Заголовок `Set-Cookie` cookie сессии; нет — `undefined`. */
  readonly sessionSetCookie?: string;
};

type RawRequest = {
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: unknown;
};

function findSessionSetCookie(response: Response): string | undefined {
  return response.headers.getSetCookie().find(header => header.startsWith(`${SESSION_COOKIE}=`));
}

/** POST сырым `fetch`: `api`-клиент harness не отдаёт заголовки ответа. */
async function rawPost(url: string, { headers, body }: RawRequest): Promise<RawAuthResponse> {
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  await response.arrayBuffer();

  return { status: response.status, sessionSetCookie: findSessionSetCookie(response) };
}

export async function rawLogin(
  baseUrl: string,
  credentials: { readonly email: string; readonly password: string },
  headers?: Readonly<Record<string, string>>
): Promise<RawAuthResponse> {
  return await rawPost(`${baseUrl}/api/login`, { headers, body: credentials });
}

/** Выход с cookie сессии из заголовка `Set-Cookie` входа. */
export async function rawLogout(
  baseUrl: string,
  loginSetCookie: string,
  headers?: Readonly<Record<string, string>>
): Promise<RawAuthResponse> {
  const cookie = loginSetCookie.split(';', 1)[0] ?? '';
  return await rawPost(`${baseUrl}/api/logout`, { headers: { ...headers, Cookie: cookie } });
}

/** Атрибуты `Set-Cookie` после пары имя=значение, без учёта регистра имён. */
export function setCookieAttributes(setCookie: string): readonly string[] {
  return setCookie
    .split(';')
    .slice(1)
    .map(attribute => attribute.trim().split('=', 1)[0]?.toLowerCase() ?? '');
}

/** `Set-Cookie` снимает cookie: пустое значение и срок в прошлом. */
export function isClearingSetCookie(setCookie: string): boolean {
  const [pair = '', ...attributes] = setCookie.split(';').map(part => part.trim());
  const expires = attributes.find(attribute => attribute.toLowerCase().startsWith('expires='));
  const expiresAt = expires === undefined ? Number.NaN : Date.parse(expires.slice('expires='.length));
  return pair === `${SESSION_COOKIE}=` && expiresAt < Date.now();
}
