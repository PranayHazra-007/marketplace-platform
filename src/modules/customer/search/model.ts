import type { Product } from '../types';
export const settings = {
  max: 120,
  min: 2,
  debounce: 300,
  history: 8,
  products: 5,
  categories: 3,
  brands: 3,
  keywords: 5,
  days: 30,
  minFuzzy: 5,
};
export const clean = (s: string) =>
  Array.from(s.normalize('NFKC').trim().replace(/\s+/gu, ' '))
    .slice(0, settings.max)
    .join('')
    .trim();
export const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
export const tokens = (s: string) => Array.from(new Set(normalize(s).split(' ').filter(Boolean)));
export type Suggestion = {
  label: string;
  group:
    | 'Products'
    | 'Brands'
    | 'Categories'
    | 'Keywords'
    | 'Recent'
    | 'Trending'
    | 'Suggested searches'
    | 'Search';
  to?: string;
  image?: string;
  context?: string;
  product?: Product;
};
export type SearchInfo = {
  query: string;
  normalized: string;
  correction?: string;
  expanded: boolean;
  related: string[];
  suggestions: Suggestion[];
};
export type HistoryItem = { term: string; normalized: string; time: number };
export type EventKind =
  'submitted' | 'results' | 'empty' | 'suggestion' | 'correction' | 'filtered' | 'clicked';
export type SearchEvent = {
  type: EventKind;
  time: number;
  id: string;
  term?: string;
  reference?: string;
  count?: number;
};
export const searchUrl = (text: string) => '/search?' + new URLSearchParams({ q: clean(text) });
