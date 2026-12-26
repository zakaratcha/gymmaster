/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig, type Plugin } from 'vite';
const dirname = typeof __dirname === 'undefined' ? path.dirname(fileURLToPath(import.meta.url)) : __dirname;

function readStandIcon(file: string) {
  return readFileSync(path.join(dirname, 'deploy/stand', file));
}

/**
 * Тестовый стенд: своё название и иконка, чтобы не спутать его с рабочим сайтом.
 * Название задаёт `VITE_STAND_NAME`, его ставит `scripts/deploy.sh test`; без него сборка обычная.
 */
function stand(name: string | undefined): Plugin | undefined {
  if (name === undefined || name === '') {
    return undefined;
  }

  const manifest = {
    name,
    short_name: 'GM Тест',
    display: 'standalone',
    background_color: '#f97316',
    theme_color: '#f97316',
    icons: [{ src: '/stand-icon-512.png', sizes: '512x512', type: 'image/png' }]
  };

  return {
    name: 'gymmaster-stand',
    apply: 'build',
    transformIndexHtml: html => ({
      html: html.replace(/(<title>)gymmaster/i, `$1${name}`),
      tags: [
        { tag: 'link', attrs: { rel: 'icon', type: 'image/svg+xml', href: '/stand-icon.svg' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/stand-icon-180.png' } },
        { tag: 'link', attrs: { rel: 'manifest', href: '/stand.webmanifest' } }
      ]
    }),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'stand-icon.svg', source: readStandIcon('icon.svg') });
      this.emitFile({ type: 'asset', fileName: 'stand-icon-180.png', source: readStandIcon('icon-180.png') });
      this.emitFile({ type: 'asset', fileName: 'stand-icon-512.png', source: readStandIcon('icon-512.png') });
      this.emitFile({ type: 'asset', fileName: 'stand.webmanifest', source: JSON.stringify(manifest) });
    }
  };
}

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  plugins: [react(), stand(process.env.VITE_STAND_NAME)],
  root: path.resolve('.'),
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
    sourcemap: true
  },
  test: {
    projects: [
      {
        extends: true,
        plugins: [
          // The plugin will run tests for the stories defined in your Storybook config
          // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
          storybookTest({
            configDir: path.join(dirname, '.storybook')
          })
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [
              {
                browser: 'chromium'
              }
            ]
          }
        }
      }
    ]
  }
});
