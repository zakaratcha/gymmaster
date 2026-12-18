import { Given, When } from '@cucumber/cucumber';

import { ClientsBlock } from '../blocks/Clients/Clients.block';
import type { CustomWorld } from '../world';

When('я перезагружаю страницу', async function (this: CustomWorld) {
  await this.page.reload();
  await new ClientsBlock(this.page).waitForVisible();
});

Given('ширина экрана {int} px', async function (this: CustomWorld, width: number) {
  const height = this.page.viewportSize()?.height;
  if (height === undefined) {
    throw new Error('У страницы не задан размер окна');
  }

  await this.page.setViewportSize({ width, height });
});

Given('размер экрана {int}×{int} px', async function (this: CustomWorld, width: number, height: number) {
  await this.page.setViewportSize({ width, height });
});

Given('в браузере включено уменьшение движения', async function (this: CustomWorld) {
  await this.page.emulateMedia({ reducedMotion: 'reduce' });
});

Given('в браузере выключено уменьшение движения', async function (this: CustomWorld) {
  await this.page.emulateMedia({ reducedMotion: 'no-preference' });
});

// Скорость 0 держит анимации в начале, в том числе начавшиеся позже и после перезагрузки.
async function setAnimationSpeed(world: CustomWorld, playbackRate: number): Promise<void> {
  if (world.animationSession === undefined) {
    world.animationSession = await world.context.newCDPSession(world.page);
    await world.animationSession.send('Animation.enable');
  }
  await world.animationSession.send('Animation.setPlaybackRate', { playbackRate });
}

Given('анимации в браузере приостановлены', async function (this: CustomWorld) {
  await setAnimationSpeed(this, 0);
});

When('анимации в браузере идут дальше', async function (this: CustomWorld) {
  await setAnimationSpeed(this, 1);
});

// Часы ставятся до первой загрузки страницы и идут с реальной скоростью, пока их не остановят.
Given('время в браузере управляется тестом', async function (this: CustomWorld) {
  await this.page.clock.install();
});

// Точка остановки впереди часов страницы: `pauseAt` в прошлое не допускается.
Given('время в браузере остановлено', async function (this: CustomWorld) {
  const pageTime = await this.page.evaluate(() => Date.now());
  await this.page.clock.pauseAt(Math.ceil((pageTime + 1000) / 1000) * 1000);
  this.browserClockPaused = true;
});

When('проходит {int} секунд', async function (this: CustomWorld, seconds: number) {
  await this.page.clock.runFor(seconds * 1000);
});
