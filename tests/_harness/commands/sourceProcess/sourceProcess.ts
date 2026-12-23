import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
/** Загрузчик TypeScript, общий с npm-скриптами и Cucumber; абсолютный URL не зависит от cwd потомка. */
const REGISTER_TS_URL = pathToFileURL(path.join(ROOT, 'scripts/register-ts.mjs')).href;

/** Аргументы `node` для запуска `.ts`-файла `entry` по исходникам. */
export function sourceProcessArgs(entry: string, args: readonly string[] = []): string[] {
  return ['--import', REGISTER_TS_URL, entry, ...args];
}

/** Окружение родителя без `NODE_OPTIONS`: загрузчик подключает `--import`, второй раз он компилировал бы каждый файл заново. */
export function sourceProcessEnv(): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== 'NODE_OPTIONS'));
}
