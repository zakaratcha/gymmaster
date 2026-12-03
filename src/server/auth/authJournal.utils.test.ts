/* eslint-disable sonarjs/no-hardcoded-ip -- адреса клиентов — входные данные тестов */
import { describe, expect, it } from 'vitest';

import { formatAuthJournalEntry } from './authJournal.utils.ts';

const NOW = new Date('2026-12-03T10:15:30.123Z');

function parse(line: string): unknown {
  expect(line.startsWith('auth-journal ')).toBe(true);
  return JSON.parse(line.slice('auth-journal '.length));
}

describe('formatAuthJournalEntry', () => {
  it('пишет неудачный вход с ISO-временем', () => {
    const line = formatAuthJournalEntry(
      { event: 'login_failed', reason: 'wrong_password', email: 'coach@local', address: '::ffff:127.0.0.1' },
      NOW
    );

    expect(parse(line)).toEqual({
      time: '2026-12-03T10:15:30.123Z',
      event: 'login_failed',
      reason: 'wrong_password',
      email: 'coach@local',
      address: '::ffff:127.0.0.1'
    });
  });

  it('пишет запись без email', () => {
    const line = formatAuthJournalEntry({ event: 'login_failed', reason: 'invalid_input', address: '127.0.0.1' }, NOW);

    expect(parse(line)).toEqual({
      time: '2026-12-03T10:15:30.123Z',
      event: 'login_failed',
      reason: 'invalid_input',
      address: '127.0.0.1'
    });
  });

  it('пишет срабатывание ограничения', () => {
    const line = formatAuthJournalEntry(
      { event: 'rate_limited', limit: 'admin_action', email: 'admin@local', address: '2001:db8::1' },
      NOW
    );

    expect(parse(line)).toEqual({
      time: '2026-12-03T10:15:30.123Z',
      event: 'rate_limited',
      limit: 'admin_action',
      email: 'admin@local',
      address: '2001:db8::1'
    });
  });

  it('пишет вытеснение пачки записей лимита', () => {
    const line = formatAuthJournalEntry(
      { event: 'rate_limit_overflow', limit: 'login_account', evicted: 1000, evictedLocked: 2, maxEvictedCount: 9 },
      NOW
    );

    expect(parse(line)).toEqual({
      time: '2026-12-03T10:15:30.123Z',
      event: 'rate_limit_overflow',
      limit: 'login_account',
      evicted: 1000,
      evictedLocked: 2,
      maxEvictedCount: 9
    });
  });

  it('экранирует перевод строки и кавычки в email — запись остаётся одной строкой', () => {
    const email = 'a"b\nauth-journal {"event":"fake"}@local';
    const line = formatAuthJournalEntry({ event: 'rate_limited', limit: 'login_account', email, address: 'x' }, NOW);

    expect(line).not.toContain('\n');
    expect(parse(line)).toMatchObject({ email });
  });
});
