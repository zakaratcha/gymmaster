import { patchApiConfig } from './patchApiConfig';

type RequestCookies = ReadonlyMap<string, string>;

function mergeCookies(
  config: { cookies?: RequestCookies } | undefined,
  cookies: RequestCookies | undefined
): { cookies?: RequestCookies } {
  if (cookies === undefined) {
    return config ?? {};
  }

  return { ...config, cookies };
}

export async function withApiCookies<R>(cookies: RequestCookies | undefined, fn: () => Promise<R>): Promise<R> {
  const restore = patchApiConfig(config => mergeCookies(config, cookies));

  try {
    return await fn();
  } finally {
    restore();
  }
}
