import { clean, normalize, settings, type HistoryItem } from './model';
const key = (id?: string) => 'storefront-search-v1-' + (id || 'guest');
export function historyFor(id?: string): HistoryItem[] {
  try {
    const data = JSON.parse(localStorage.getItem(key(id)) || '[]');
    return Array.isArray(data)
      ? data
          .filter((x) => typeof x?.term === 'string' && normalize(x.term) === x.normalized)
          .slice(0, settings.history)
      : [];
  } catch {
    return [];
  }
}
export function saveHistory(id?: string, term?: string, remove?: string) {
  const list = historyFor(id);
  const value = clean(term || ''),
    normalized = normalize(value);
  if (term && (!normalized || /@|(?:\d[\s-]*){7}|password|passcode|secret|https?:/i.test(value)))
    return list;
  const next = remove
    ? list.filter((x) => x.normalized !== remove)
    : term
      ? [
          { term: value, normalized, time: Date.now() },
          ...list.filter((x) => x.normalized !== normalized),
        ].slice(0, settings.history)
      : [];
  try {
    localStorage.setItem(key(id), JSON.stringify(next));
  } catch {
    /* History is optional. */
  }
  return next;
}
