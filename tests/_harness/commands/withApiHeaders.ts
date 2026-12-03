import type { RequestConfigWithCache } from '../../../src/services/api/api.models';
import { patchApiConfig } from './patchApiConfig';

type RequestHeaders = Readonly<Record<string, string>>;

function mergeHeaders(config: RequestConfigWithCache | undefined, headers: RequestHeaders): RequestConfigWithCache {
  return { ...config, headers: { ...config?.headers, ...headers } };
}

/** Дополняет заголовки всех запросов `api` внутри `fn`; вкладывается с `withApiCookies` в любом порядке. */
export async function withApiHeaders<R>(headers: RequestHeaders, fn: () => Promise<R>): Promise<R> {
  const restore = patchApiConfig(config => mergeHeaders(config, headers));

  try {
    return await fn();
  } finally {
    restore();
  }
}
