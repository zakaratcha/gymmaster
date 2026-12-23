/** Атрибуты `Set-Cookie` после пары имя=значение: имя в нижнем регистре → значение (`''` у флага). */
export function parseSetCookieAttributes(setCookie: string): ReadonlyMap<string, string> {
  return new Map(
    setCookie
      .split(';')
      .slice(1)
      .map(attribute => {
        const [name = '', ...value] = attribute.trim().split('=');
        return [name.toLowerCase(), value.join('=')] as const;
      })
  );
}
