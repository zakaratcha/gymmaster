import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDefaultTsConfig, tsCompilerOptionsToSwcConfig } from '@swc-node/register/read-default-tsconfig';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const LOADER_TSCONFIG = path.join(ROOT, 'tsconfig.loader.json');
const SOURCE_FILE = path.join(ROOT, 'src/server/index.ts');

/**
 * Опции SWC, которые `scripts/register-ts.mjs` получает из `tsconfig.loader.json`.
 * Если конфиг не разобрался, загрузчик молча берёт умолчания (ES2018, без декораторов): тест это ловит.
 */
describe('tsconfig.loader.json', () => {
  beforeEach(() => {
    // Режим source maps из окружения (и устаревший `SWC_NODE_INLINE_SOURCE_MAP`, который при импорте модуля
    // превращается в него) переопределяет `sourceMap` конфига; пустое значение — режим по умолчанию.
    vi.stubEnv('SWC_NODE_SOURCE_MAP_MODE', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('отдаёт SWC target ES2022, метаданные декораторов и source maps', () => {
    const swc = tsCompilerOptionsToSwcConfig(readDefaultTsConfig(LOADER_TSCONFIG), SOURCE_FILE);

    expect(swc).toMatchObject({
      target: 'es2022',
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
      sourcemap: true
    });
  });
});
