/* eslint-disable sonarjs/no-hardcoded-ip -- адреса клиентов — входные данные тестов */
import { describe, expect, it } from 'vitest';

import { toClientAddressKey } from './clientAddress.utils.ts';

describe('toClientAddressKey', () => {
  it('оставляет IPv4 как есть', () => {
    expect(toClientAddressKey('203.0.113.7')).toBe('203.0.113.7');
  });

  it('приводит IPv4-mapped IPv6 к IPv4 в любом регистре и записи', () => {
    expect(toClientAddressKey('::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(toClientAddressKey('::FFFF:203.0.113.7')).toBe('203.0.113.7');
    expect(toClientAddressKey('::ffff:7f00:1')).toBe('127.0.0.1');
    expect(toClientAddressKey('0:0:0:0:0:ffff:cb00:7107')).toBe('203.0.113.7');
  });

  it('сводит сжатые формы IPv6 к сети /64', () => {
    expect(toClientAddressKey('::')).toBe('0000:0000:0000:0000::/64');
    expect(toClientAddressKey('::1')).toBe('0000:0000:0000:0000::/64');
    expect(toClientAddressKey('2001:db8::1')).toBe('2001:0db8:0000:0000::/64');
    expect(toClientAddressKey('2001:db8:1:2::5')).toBe('2001:0db8:0001:0002::/64');
  });

  it('сводит полную форму и верхний регистр к той же сети', () => {
    expect(toClientAddressKey('2001:0DB8:0001:0002:0000:0000:0000:0005')).toBe('2001:0db8:0001:0002::/64');
  });

  it('отбрасывает зону', () => {
    expect(toClientAddressKey('fe80::1%eth0')).toBe('fe80:0000:0000:0000::/64');
  });

  it('даёт один ключ адресам одной /64 и разные — соседним /64', () => {
    expect(toClientAddressKey('2001:db8:1:2::1')).toBe(toClientAddressKey('2001:db8:1:2:ffff:ffff:ffff:ffff'));
    expect(toClientAddressKey('2001:db8:1:2::1')).not.toBe(toClientAddressKey('2001:db8:1:3::1'));
  });

  it('оставляет неизвестное значение и мусор без изменений', () => {
    expect(toClientAddressKey('unknown')).toBe('unknown');
    expect(toClientAddressKey('not-an-ip')).toBe('not-an-ip');
    expect(toClientAddressKey('')).toBe('');
  });
});
