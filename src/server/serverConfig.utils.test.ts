/* eslint-disable sonarjs/no-hardcoded-ip -- адреса прокси — входные данные тестов */
import { describe, expect, it } from 'vitest';

import type { ServerEnv } from './serverConfig.models.ts';
import { parseServerConfig, parseSessionTtlDays } from './serverConfig.utils.ts';

function trustProxy(value: string | undefined): readonly string[] {
  return parseServerConfig({ GYMMASTER_TRUST_PROXY: value }).trustProxy;
}

describe('parseServerConfig', () => {
  it('без переменных возвращает безопасные умолчания', () => {
    expect(parseServerConfig({})).toEqual({
      port: 3000,
      host: '127.0.0.1',
      cookieSecure: true,
      trustProxy: [],
      sessionTtlDays: 30
    });
  });

  it('не читает NODE_ENV', () => {
    expect(parseServerConfig({ NODE_ENV: 'development' }).cookieSecure).toBe(true);
  });

  describe('PORT', () => {
    it.each([
      ['1', 1],
      ['8080', 8080],
      ['65535', 65_535]
    ])('принимает %s', (value, port) => {
      expect(parseServerConfig({ PORT: value }).port).toBe(port);
    });

    it.each(['', '0', '-1', '3000abc', '30.5', ' 3000', 'abc', '65536'])('отклоняет %j', value => {
      expect(() => parseServerConfig({ PORT: value })).toThrow(/PORT/);
    });
  });

  describe('GYMMASTER_HOST', () => {
    it.each([undefined, ''])('%j — 127.0.0.1', value => {
      expect(parseServerConfig({ GYMMASTER_HOST: value }).host).toBe('127.0.0.1');
    });

    it.each(['0.0.0.0', '::', '10.0.0.5', 'localhost'])('%s — как есть', value => {
      expect(parseServerConfig({ GYMMASTER_HOST: value }).host).toBe(value);
    });
  });

  describe('GYMMASTER_COOKIE_SECURE', () => {
    it.each([
      [undefined, true],
      ['', true],
      ['true', true],
      ['false', false]
    ])('%j — %s', (value, secure) => {
      expect(parseServerConfig({ GYMMASTER_COOKIE_SECURE: value }).cookieSecure).toBe(secure);
    });

    it.each(['no', '0', '1', 'TRUE', 'False', ' false'])('отклоняет %j', value => {
      expect(() => parseServerConfig({ GYMMASTER_COOKIE_SECURE: value })).toThrow(/GYMMASTER_COOKIE_SECURE/);
    });
  });

  describe('GYMMASTER_TRUST_PROXY', () => {
    it.each([undefined, '', ' '.repeat(3)])('%j — никому не доверять', value => {
      expect(trustProxy(value)).toEqual([]);
    });

    it('разбирает список через запятую с пробелами', () => {
      expect(trustProxy(' loopback , 10.0.0.0/8,::1 ')).toEqual(['loopback', '10.0.0.0/8', '::1']);
    });

    it.each(['loopback', 'linklocal', 'uniquelocal'])('принимает имя %s', name => {
      expect(trustProxy(name)).toEqual([name]);
    });

    it.each(['127.0.0.1', '10.1.2.3', '::1', 'fd00::5', '2001:db8::1'])('принимает адрес %s', address => {
      expect(trustProxy(address)).toEqual([address]);
    });

    it.each(['10.0.0.0/1', '10.0.0.0/8', '10.0.0.1/32', '2001:db8::/1', '2001:db8::/64', '::1/128'])(
      'принимает подсеть %s',
      subnet => {
        expect(trustProxy(subnet)).toEqual([subnet]);
      }
    );

    it.each([
      '0.0.0.0/0',
      '10.0.0.0/0',
      '::/0',
      '10.0.0.0/33',
      '::1/129',
      '10.0.0.0/',
      '10.0.0.0/8/8',
      '10.0.0.0/-1',
      '10.0.0.0/255.0.0.0',
      'host/8'
    ])('отклоняет подсеть %j', subnet => {
      expect(() => trustProxy(subnet)).toThrow(/GYMMASTER_TRUST_PROXY/);
    });

    it.each(['1', '2', 'true', 'false', 'Loopback', 'localhost', 'example.com', '10.0.0', '999.0.0.1', 'мусор'])(
      'отклоняет элемент %j',
      item => {
        expect(() => trustProxy(item)).toThrow(/GYMMASTER_TRUST_PROXY/);
      }
    );

    it.each(['loopback,', ',loopback', 'loopback,,10.0.0.1', 'loopback, ,10.0.0.1'])(
      'отклоняет пустой элемент в %j',
      value => {
        expect(() => trustProxy(value)).toThrow(/GYMMASTER_TRUST_PROXY/);
      }
    );

    it('называет некорректный элемент в ошибке', () => {
      expect(() => trustProxy('loopback, 1')).toThrow('"1"');
    });
  });

  describe('SESSION_TTL_DAYS', () => {
    it('берёт срок сессии из переменной', () => {
      expect(parseServerConfig({ SESSION_TTL_DAYS: '7' }).sessionTtlDays).toBe(7);
    });

    it('отклоняет некорректный срок с именем переменной', () => {
      expect(() => parseServerConfig({ SESSION_TTL_DAYS: 'abc' })).toThrow(
        'Некорректная переменная окружения SESSION_TTL_DAYS: "abc"'
      );
    });

    it('проверяется после остальных переменных', () => {
      expect(() => parseServerConfig({ PORT: 'abc', SESSION_TTL_DAYS: 'abc' })).toThrow(/PORT/);
    });
  });
});

describe('parseSessionTtlDays', () => {
  it('без переменной — 30', () => {
    const env: ServerEnv = {};
    expect(parseSessionTtlDays(env.SESSION_TTL_DAYS)).toBe(30);
  });

  it.each([
    ['1', 1],
    ['030', 30],
    ['36500', 36_500]
  ])('принимает %j', (value, days) => {
    expect(parseSessionTtlDays(value)).toBe(days);
  });

  it.each(['', '0', '36501', 'abc', '30abc', ' 30', '+30', '1e3', '-1'])('отклоняет %j', value => {
    expect(() => parseSessionTtlDays(value)).toThrow(
      `Некорректная переменная окружения SESSION_TTL_DAYS: ${JSON.stringify(value)}`
    );
  });
});
