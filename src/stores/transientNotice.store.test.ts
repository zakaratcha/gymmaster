import { isObservableProp } from 'mobx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TRANSIENT_NOTICE_MS, TransientNoticeStore } from './transientNotice.store.ts';

describe('TransientNoticeStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('срок показа — 4 секунды', () => {
    expect(TRANSIENT_NOTICE_MS).toBe(4000);
  });

  it('текст наблюдаемый, до show пустой', () => {
    const store = new TransientNoticeStore();

    expect(isObservableProp(store, 'text')).toBe(true);
    expect(store.text).toBeUndefined();
  });

  it('show ставит текст', () => {
    const store = new TransientNoticeStore();

    store.show('Упражнение «Присед» закрыто');

    expect(store.text).toBe('Упражнение «Присед» закрыто');
  });

  it('текст держится 3999 мс и сбрасывается на 4000 мс', () => {
    const store = new TransientNoticeStore();
    store.show('Упражнение «Присед» закрыто');

    vi.advanceTimersByTime(3999);
    expect(store.text).toBe('Упражнение «Присед» закрыто');

    vi.advanceTimersByTime(1);
    expect(store.text).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('повторный show заменяет текст и перезапускает срок', () => {
    const store = new TransientNoticeStore();
    store.show('Упражнение «Присед» закрыто');
    vi.advanceTimersByTime(3000);

    store.show('Упражнение «Жим» закрыто');
    expect(store.text).toBe('Упражнение «Жим» закрыто');
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(3999);
    expect(store.text).toBe('Упражнение «Жим» закрыто');

    vi.advanceTimersByTime(1);
    expect(store.text).toBeUndefined();
  });

  it('hide сбрасывает текст и снимает таймер', () => {
    const store = new TransientNoticeStore();
    store.show('Упражнение «Присед» закрыто');
    vi.advanceTimersByTime(1000);

    store.hide();

    expect(store.text).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('после hide прежний таймер не сбрасывает новое сообщение', () => {
    const store = new TransientNoticeStore();
    store.show('Упражнение «Присед» закрыто');
    vi.advanceTimersByTime(1000);
    store.hide();

    store.show('Упражнение «Жим» закрыто');
    vi.advanceTimersByTime(3999);
    expect(store.text).toBe('Упражнение «Жим» закрыто');

    vi.advanceTimersByTime(1);
    expect(store.text).toBeUndefined();
  });

  it('hide без show ничего не меняет', () => {
    const store = new TransientNoticeStore();

    store.hide();

    expect(store.text).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('dispose до истечения срока не сбрасывает текст позже и не оставляет таймеров', () => {
    const store = new TransientNoticeStore();
    store.show('Упражнение «Присед» закрыто');
    vi.advanceTimersByTime(1000);

    store.dispose();

    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(TRANSIENT_NOTICE_MS);
    expect(store.text).toBe('Упражнение «Присед» закрыто');
  });

  it('dispose без show ничего не делает', () => {
    const store = new TransientNoticeStore();

    store.dispose();

    expect(store.text).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
