import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button } from '../Button/Button';
import { DialogActions } from './Actions/Dialog-Actions';
import { DialogContent } from './Content/Dialog-Content';
import { Dialog } from './Dialog';
import { DialogTitle } from './Title/Dialog-Title';

const meta = {
  title: 'Blocks/Dialog',
  component: Dialog,
  args: {
    ariaLabel: 'Диалог',
    children: 'Содержимое диалога',
    onCancel: () => null
  }
} satisfies Meta<typeof Dialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: args => (
    <Dialog {...args}>
      <DialogTitle>Заголовок диалога</DialogTitle>
      <DialogContent>
        <p>Текст диалога</p>
      </DialogContent>
      <DialogActions>
        <Button>Отмена</Button>
        <Button color='primary'>Подтвердить</Button>
      </DialogActions>
    </Dialog>
  )
};

export const WithError: Story = {
  render: args => (
    <Dialog {...args}>
      <DialogTitle>Ошибка</DialogTitle>
      <DialogContent>
        <p role='alert'>Не удалось выполнить действие</p>
      </DialogContent>
      <DialogActions>
        <Button color='primary'>Закрыть</Button>
      </DialogActions>
    </Dialog>
  )
};

export const WithClose: Story = {
  args: {
    closable: true,
    closeDisabled: false
  },
  render: args => (
    <Dialog {...args}>
      <DialogTitle>Переименовать тег «верх тела и плечевой пояс»</DialogTitle>
      <DialogContent>
        <p>Крестик в шапке закрывает окно, как «Отмена». Длинный заголовок переносится и не заходит под крестик.</p>
      </DialogContent>
      <DialogActions>
        <Button>Отмена</Button>
        <Button color='primary'>Сохранить</Button>
      </DialogActions>
    </Dialog>
  )
};

export const WithCloseDisabled: Story = {
  args: {
    closable: true,
    closeDisabled: true
  },
  render: args => (
    <Dialog {...args}>
      <DialogTitle>Новое упражнение</DialogTitle>
      <DialogContent>
        <p>Идёт сохранение: крестик недоступен, как и «Отмена».</p>
      </DialogContent>
      <DialogActions>
        <Button disabled>Отмена</Button>
        <Button color='primary' disabled>
          Сохранить
        </Button>
      </DialogActions>
    </Dialog>
  )
};

export const WithVerticalActions: Story = {
  render: args => (
    <Dialog {...args}>
      <DialogTitle>Завершить тренировку?</DialogTitle>
      <DialogContent>
        <p>Три действия с длинными подписями не помещаются в строку и стоят столбиком во всю ширину окна.</p>
      </DialogContent>
      <DialogActions vertical>
        <Button>Отмена</Button>
        <Button>Удалить неотмеченные и завершить</Button>
        <Button color='primary'>Оставить и завершить</Button>
      </DialogActions>
    </Dialog>
  )
};
