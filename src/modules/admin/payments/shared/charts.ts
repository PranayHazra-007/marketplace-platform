export type Series = { name: string; color: string };
export type Chart = { title: string; series: Series[] };
export const one: Series[] = [{ name: 'value', color: '#5262db' }];
export const pair = (good: string, bad: string): Series[] => [
  { name: good, color: '#22a785' },
  { name: bad, color: '#dc7e90' },
];
