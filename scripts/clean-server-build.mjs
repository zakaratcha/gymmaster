// Удаляет прежнюю сборку сервера перед tsc: иначе в ней остаются файлы удалённых модулей. Клиентскую сборку чистит Vite.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

for (const dir of ['dist/server', 'dist/services']) {
  fs.rmSync(path.join(root, dir), { recursive: true, force: true });
}
