import { action, makeObservable, observable } from 'mobx';

/** Сколько показывается кратковременное сообщение. */
export const TRANSIENT_NOTICE_MS = 4000;

/** Кратковременное сообщение: текст сбрасывается через `TRANSIENT_NOTICE_MS` после последнего `show`. */
export class TransientNoticeStore {
  @observable text?: string;

  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    makeObservable(this);
  }

  @action
  show(text: string): void {
    this.text = text;
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.hide();
    }, TRANSIENT_NOTICE_MS);
  }

  /** Скрывает сообщение сразу: текст сбрасывается, таймер снимается. */
  @action
  hide(): void {
    this.clearTimer();
    this.text = undefined;
  }

  dispose(): void {
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }
}
