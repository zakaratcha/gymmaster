// Загрузчик TypeScript для запуска по исходникам: dev-сервер, служебные команды, Cucumber и дочерние процессы обвязки.
// Подключается через `node --import`; собранный сервер (`dist/server`) его не использует.
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Поток хуков получает копию окружения на момент `register`, поэтому конфиг задаётся до регистрации.
// Если конфиг не разберётся, загрузчик молча возьмёт умолчания: это ловит tests/_harness/config/tsLoaderConfig.test.ts.
process.env.SWC_NODE_PROJECT = path.join(root, 'tsconfig.loader.json');
// Стек ошибок — по строкам исходных `.ts`-файлов.
process.setSourceMapsEnabled(true);
// Node 26 считает `register` устаревшим (DEP0205), а синхронных хуков для `registerHooks` у @swc-node/register 1.12.1 нет.
// Предупреждение скрыто только на время вызова, иначе оно попадает в stderr каждой команды.
const { noDeprecation } = process;
process.noDeprecation = true;
register('@swc-node/register/esm', import.meta.url);
process.noDeprecation = noDeprecation;
