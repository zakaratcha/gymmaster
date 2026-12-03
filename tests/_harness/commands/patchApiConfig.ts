import type { RequestConfigWithCache } from '../../../src/services/api/api.models';
import { api } from '../../../src/services/api/api.service';

type ConfigTransform = (config: RequestConfigWithCache | undefined) => RequestConfigWithCache;

/**
 * Подменяет методы `api`, дополняя `config` каждого запроса. Прежние методы вызываются через `call`
 * без `bind`, а восстановление возвращает ровно прежние ссылки: хук `After` сверяет их с исходными.
 */
export function patchApiConfig(transform: ConfigTransform): () => void {
  const original = {
    get: api.get,
    post: api.post,
    delete: api.delete,
    patch: api.patch,
    put: api.put
  };

  api.get = async <T>(url: string, config?: RequestConfigWithCache): Promise<T> =>
    (await original.get.call(api, url, transform(config))) as T;
  api.post = async <T>(url: string, data?: unknown, config?: RequestConfigWithCache): Promise<T> =>
    (await original.post.call(api, url, data, transform(config))) as T;
  api.delete = async <T>(url: string, config?: RequestConfigWithCache): Promise<T> =>
    (await original.delete.call(api, url, transform(config))) as T;
  api.patch = async <T>(url: string, data?: unknown, config?: RequestConfigWithCache): Promise<T> =>
    (await original.patch.call(api, url, data, transform(config))) as T;
  api.put = async <T>(url: string, data?: unknown, config?: RequestConfigWithCache): Promise<T> =>
    (await original.put.call(api, url, data, transform(config))) as T;

  return () => {
    Object.assign(api, original);
  };
}
