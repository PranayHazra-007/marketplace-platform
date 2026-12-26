import { wordsPerMinute, type Block } from '../types/domain';

const blocked =
  /<\s*(script|style|iframe|object|embed|svg|math|form|link|meta|base|template)\b[\s\S]*?(<\s*\/\s*\1\s*>|$)/gi;
const allowed = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'a',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'code',
  'pre',
  'hr',
]);
const escapeText = (s: string) =>
  s.replace(/&(?![a-zA-Z]+;|#\d+;)/g, '&amp;').replace(/"/g, '&quot;');
/** Links stay on http, https, mailto, tel or a relative path. */
const hasControl = (v: string) => [...v].some((c) => c.charCodeAt(0) < 32);
export const safeHref = (v: string) =>
  /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(v.trim()) &&
  !hasControl(v.trim()) &&
  !/\s/.test(v.trim().replace(/%20/g, ''));
/**
 * Keeps a short list of tags and one attribute: href on a link. Everything else is removed.
 * shortcut: a tag-level allowlist, not a full HTML parser. Upgrade when pasted HTML must keep tables or styles.
 */
export function sanitizeRich(html: string) {
  return html
    .replace(blocked, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(
      /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g,
      (_, close: string, tag: string, attrs: string) => {
        const name = tag.toLowerCase();
        if (!allowed.has(name)) return '';
        if (close) return '</' + name + '>';
        if (name === 'a') {
          const href = /\shref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(' ' + attrs);
          const value = (href?.[2] ?? href?.[3] ?? href?.[4] ?? '').trim();
          return value && safeHref(value)
            ? '<a href="' + escapeText(value) + '" rel="noopener noreferrer">'
            : '<a>';
        }
        return '<' + name + '>';
      },
    )
    .replace(/<(?![/a-zA-Z])/g, '&lt;');
}
export const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const wordsOf = (b: Block): string => {
  switch (b.type) {
    case 'heading':
    case 'paragraph':
      return b.text;
    case 'rich':
      return plain(b.html);
    case 'list':
      return b.items.join(' ');
    case 'faq':
      return b.items.map((i) => i.question + ' ' + i.answer).join(' ');
    case 'table':
      return [...b.headers, ...b.rows.flat()].join(' ');
    case 'columns':
      return [...b.left, ...b.right].map(wordsOf).join(' ');
    default:
      return '';
  }
};
export const wordCount = (blocks: Block[]) =>
  blocks.map(wordsOf).join(' ').split(/\s+/).filter(Boolean).length;
export const readingMinutes = (blocks: Block[]) =>
  Math.max(1, Math.ceil(wordCount(blocks) / wordsPerMinute));
