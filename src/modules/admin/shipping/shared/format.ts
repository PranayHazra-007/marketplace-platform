/** Editable text for a list such as PIN rules or cities. */
export const join = (list: string[]) => list.join(', ');
export const parts = (text: string) =>
  text
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
export const yesNo = ['Yes', 'No'];
/** Keys that hold paise in the store and rupees in a form. */
export function convert<T extends object>(
  data: T,
  keys: readonly (keyof T)[],
  change: (n: number) => number,
): T {
  return { ...data, ...Object.fromEntries(keys.map((k) => [k, change(Number(data[k]))])) };
}
