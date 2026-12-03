import { Given, Then, When } from '@cucumber/cucumber';

import type { CustomWorld } from '../../world';
import { SplitTagManagerBlock } from './SplitTagManager.block';

function parseTags(value: string): readonly string[] {
  return value.split(',').map(tag => tag.trim());
}

When('я открываю управление тегами', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).open();
});

When('я нажимаю «Закрыть» в окне управления тегами', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).close();
});

When('я нажимаю Escape в окне управления тегами', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).pressEscape();
});

When(
  'я переименовываю в окне управления тегами тег {string} в {string}',
  async function (this: CustomWorld, tag: string, value: string) {
    await new SplitTagManagerBlock(this.page).rename(tag, value);
  }
);

When(
  'я открываю переименование тега {string} в окне управления тегами',
  async function (this: CustomWorld, tag: string) {
    await new SplitTagManagerBlock(this.page).openRename(tag);
  }
);

When('я ввожу в форме переименования тега имя {string}', async function (this: CustomWorld, value: string) {
  await new SplitTagManagerBlock(this.page).fillRename(value);
});

When('я очищаю имя и сохраняю форму переименования тега', async function (this: CustomWorld) {
  const block = new SplitTagManagerBlock(this.page);
  await block.fillRename('');
  await block.submitRenameWithoutRequest();
});

When('я сохраняю форму переименования тега, ожидая ошибку {int}', async function (this: CustomWorld, status: number) {
  await new SplitTagManagerBlock(this.page).submitRename(status);
});

Given('переименование тега завершится ошибкой', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).failNextMutation('PATCH');
});

Given('удаление тега завершится ошибкой', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).failNextMutation('DELETE');
});

Given('первая загрузка использования тега завершится ошибкой', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).failFirstUsageLoad();
});

When(
  'я удаляю в окне управления тегами тег {string} с подтверждением',
  async function (this: CustomWorld, tag: string) {
    await new SplitTagManagerBlock(this.page).delete(tag);
  }
);

When('я выбираю «Удалить» у тега {string} в окне управления тегами', async function (this: CustomWorld, tag: string) {
  await new SplitTagManagerBlock(this.page).openDelete(tag);
});

When('я отменяю удаление тега', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).cancelDelete();
});

When('я подтверждаю удаление тега, ожидая ошибку {int}', async function (this: CustomWorld, status: number) {
  await new SplitTagManagerBlock(this.page).submitDelete(status);
});

When('я нажимаю «Повторить» в подтверждении удаления тега', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).retryUsage();
});

Then('окно управления тегами показывает теги {string}', async function (this: CustomWorld, tags: string) {
  await new SplitTagManagerBlock(this.page).expectTags(parseTags(tags));
});

Then(
  'окно управления тегами показывает теги {string} с действиями «Переименовать» и «Удалить»',
  async function (this: CustomWorld, tags: string) {
    const block = new SplitTagManagerBlock(this.page);
    await block.expectTags(parseTags(tags));
    await block.expectTagActions(parseTags(tags));
  }
);

Then('окно управления тегами показывает «Тегов пока нет»', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).expectEmpty();
});

Then('окно управления тегами закрыто', async function (this: CustomWorld) {
  await new SplitTagManagerBlock(this.page).expectClosed();
});

Then(
  'форма переименования тега открыта с именем {string} и показывает ошибку {string}',
  async function (this: CustomWorld, value: string, message: string) {
    await new SplitTagManagerBlock(this.page).expectRenameError(value, message);
  }
);

Then('подтверждение удаления тега показывает {string}', async function (this: CustomWorld, text: string) {
  await new SplitTagManagerBlock(this.page).expectDeleteConfirmText(text);
});

Then(
  'подтверждение удаления тега открыто и показывает ошибку {string}',
  async function (this: CustomWorld, message: string) {
    await new SplitTagManagerBlock(this.page).expectDeleteError(message);
  }
);

Then('каждое слово тега {string} показано целиком на одной строке', async function (this: CustomWorld, tag: string) {
  await new SplitTagManagerBlock(this.page).expectTagWordsUnbroken(tag);
});

Then(
  'действия «Переименовать» и «Удалить» тега {string} показаны под его именем',
  async function (this: CustomWorld, tag: string) {
    await new SplitTagManagerBlock(this.page).expectTagActionsBelowName(tag);
  }
);
