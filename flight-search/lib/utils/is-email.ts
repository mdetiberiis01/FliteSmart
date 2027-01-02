/** One plain address. Commas and brackets could make a mail service read it as several. */
export function isEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@,;<>"()]+@[^\s@,;<>"()]+\.[^\s@,;<>"()]+$/.test(value);
}
