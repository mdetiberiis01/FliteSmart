/** Lower case and without accents, so that "Zürich" and "zurich" match. */
export function withoutAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
