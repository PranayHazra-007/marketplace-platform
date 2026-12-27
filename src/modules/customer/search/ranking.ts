import { normalize, settings, tokens } from './model';
export const synonyms = [
  ['mobile', 'smartphone', 'cell phone'],
  ['earphones', 'earbuds'],
  ['television', 'tv'],
  ['refrigerator', 'fridge'],
  ['notebook', 'laptop'],
  ['tee', 't shirt', 'tshirt'],
  ['headsets', 'headset', 'headphones'],
  ['sneakers', 'trainers'],
];
export const weights = [90, 68, 56, 44, 24];
export function closeWord(a: string, b: string) {
  if (
    a.length < settings.minFuzzy ||
    Math.abs(a.length - b.length) > 1 ||
    !(/^\p{L}+$/u.test(a) && /^\p{L}+$/u.test(b))
  )
    return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}
type Document = { title: string; identifiers: string[]; fields: string[][] };
const cache = new Map<string, Document>();
export function indexFields(fields: string[], identifiers: string[] = []) {
  const key = JSON.stringify([fields, identifiers]);
  let doc = cache.get(key);
  if (!doc) {
    doc = {
      title: normalize(fields[0]),
      identifiers: identifiers.map(normalize),
      fields: fields.map(tokens),
    };
    if (cache.size >= 1600) cache.delete(cache.keys().next().value!);
    cache.set(key, doc);
  }
  return doc;
}
const plural = (s: string) =>
  s.length > 3 && /^[a-z]+s$/.test(s) && !s.endsWith('ss') ? s.slice(0, -1) : s;
const compact = (s: string) => s.replaceAll(' ', '');
export function queryPlan(query: string) {
  const normalized = normalize(query);
  const words = tokens(normalized);
  const groups: { term: string; alternatives: string[] }[] = [];
  for (let i = 0; i < words.length; i++) {
    const pair = words.slice(i, i + 2).join(' ');
    const term =
      pair.includes(' ') && synonyms.some((g) => g.includes(pair)) ? (i++, pair) : words[i];
    groups.push({ term, alternatives: synonyms.find((g) => g.includes(term)) ?? [] });
  }
  return { normalized, groups };
}
export type Match = { score: number; expanded: boolean; correction?: string };
export function rank(doc: Document, plan: ReturnType<typeof queryPlan>): Match | undefined {
  const { normalized: q, groups } = plan;
  if (!q) return;
  if (doc.title === q || doc.identifiers.some((id) => id === q || compact(id) === compact(q)))
    return { score: 1200, expanded: false };
  let points = 0,
    expanded = false;
  const corrected: string[] = [];
  for (const { term, alternatives } of groups) {
    let best = 0,
      fix = '';
    for (const [i, field] of doc.fields.entries()) {
      const weight = weights[i];
      if (best >= weight) continue;
      if (term.includes(' ') && term.split(' ').every((w) => field.includes(w))) {
        best = weight;
        fix = '';
        continue;
      }
      for (const token of field) {
        if (token === term || plural(term) === plural(token)) {
          best = weight;
          fix = '';
          break;
        }
        if (term.length >= 2 && !/\d/.test(term) && token.startsWith(term) && best < weight - 8) {
          best = weight - 8;
          fix = '';
        }
        if (best < 10 && closeWord(term, token)) {
          best = 10;
          fix = token;
        }
      }
      if (
        best < 18 &&
        alternatives.some((alt) => alt !== term && alt.split(' ').every((w) => field.includes(w)))
      ) {
        best = 18;
        fix = '';
      }
    }
    if (!best) return;
    expanded ||= best === 18 || best === 10;
    corrected.push(fix || term);
    points += best;
  }
  const exactPhrase = (' ' + doc.title + ' ').includes(' ' + q + ' ');
  const correction = corrected.join(' ');
  return {
    score:
      points / groups.length +
      (exactPhrase ? 500 : doc.title.startsWith(q) && q.length >= 2 ? 300 : 0),
    expanded,
    correction: correction !== groups.map((g) => g.term).join(' ') ? correction : undefined,
  };
}
