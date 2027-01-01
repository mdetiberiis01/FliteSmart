/** Just enough of the protocol buffer format to write the links Google's travel pages use. */
function varint(value: number): number[] {
  const bytes: number[] = [];
  for (; value > 127; value = Math.floor(value / 128)) bytes.push((value % 128) | 128);
  return [...bytes, value];
}
export const number = (field: number, value: number) => [...varint(field * 8), ...varint(value)];
export const message = (field: number, body: number[]) => [...varint(field * 8 + 2), ...varint(body.length), ...body];
export const text = (field: number, value: string) => message(field, Array.from(value, (c) => c.charCodeAt(0)));

export function bytesToBase64Url(bytes: number[]): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
