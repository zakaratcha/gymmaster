import { isIPv4, isIPv6 } from 'node:net';

const IPV6_GROUPS = 8;
const IPV4_MAPPED_PREFIX = [0, 0, 0, 0, 0, 0xff_ff];

function ipv4ToGroups(address: string): number[] {
  const [a = 0, b = 0, c = 0, d = 0] = address.split('.').map(part => Number.parseInt(part, 10));
  return [a * 256 + b, c * 256 + d];
}

function parseGroups(part: string): number[] {
  if (part === '') {
    return [];
  }

  return part.split(':').flatMap(group => (group.includes('.') ? ipv4ToGroups(group) : [Number.parseInt(group, 16)]));
}

/** Разворачивает корректный IPv6-адрес без зоны в восемь 16-битных групп. */
function expandIpv6(address: string): number[] {
  const [head = '', tail] = address.split('::');
  const headGroups = parseGroups(head);
  if (tail === undefined) {
    return headGroups;
  }

  const tailGroups = parseGroups(tail);
  const zeros = Array.from({ length: IPV6_GROUPS - headGroups.length - tailGroups.length }, () => 0);
  return [...headGroups, ...zeros, ...tailGroups];
}

function isIpv4Mapped(groups: readonly number[]): boolean {
  return IPV4_MAPPED_PREFIX.every((value, index) => groups[index] === value);
}

function groupsToIpv4(high: number, low: number): string {
  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
}

/** Ключ адреса клиента для лимита: IPv4 как есть, IPv4-mapped — IPv4, прочий IPv6 — сеть /64. */
export function toClientAddressKey(address: string): string {
  if (isIPv4(address)) {
    return address;
  }

  const withoutZone = address.split('%', 1)[0] ?? address;
  if (!isIPv6(withoutZone)) {
    return address;
  }

  const groups = expandIpv6(withoutZone);
  if (isIpv4Mapped(groups)) {
    return groupsToIpv4(groups[6] ?? 0, groups[7] ?? 0);
  }

  const network = groups
    .slice(0, 4)
    .map(group => group.toString(16).padStart(4, '0'))
    .join(':');
  return `${network}::/64`;
}
