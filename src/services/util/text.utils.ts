/** Текст без пробелов по краям, идущие подряд пробельные символы — одним пробелом. */
export function collapseSpaces(text: string): string {
  return text.trim().replaceAll(/\s+/g, ' ');
}
