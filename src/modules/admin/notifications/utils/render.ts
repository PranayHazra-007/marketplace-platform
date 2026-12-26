import { safeHref, sanitizeRich } from '../../cms/shared/utils/rich';
import { forbiddenWords, variableDefs, type VariableDef } from '../constants';
import type { NotificationChannel, NotificationContent } from '../types';

const pattern = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g;
export const escapeHtml = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const placeholdersIn = (...texts: string[]) => [
  ...new Set(texts.flatMap((t) => [...t.matchAll(pattern)].map((m) => m[1]))),
];
/** Placeholders that the event cannot fill, and words that must never be in a template. */
export function checkPlaceholders(texts: string[], allowed: string[]) {
  const used = placeholdersIn(...texts);
  const known = new Set(variableDefs.map((v) => v.key));
  return {
    used,
    unknown: used.filter((k) => !known.has(k)),
    outsideEvent: used.filter((k) => known.has(k) && !allowed.includes(k)),
    forbidden: texts.some((t) => forbiddenWords.test(t)),
  };
}
export function fill(text: string, data: Record<string, string>, escape = false) {
  const missing: string[] = [];
  const out = text.replace(pattern, (_, key: string) => {
    const value = data[key];
    if (value === undefined || value === '') {
      missing.push(key);
      return '';
    }
    return escape ? escapeHtml(value) : value;
  });
  return { text: out, missing: [...new Set(missing)] };
}
export function fillContent(content: NotificationContent, data: Record<string, string>) {
  const parts = {
    subject: fill(content.subject, data),
    title: fill(content.title, data),
    message: fill(content.message, data),
    html: fill(content.html, data, true),
    ctaLabel: fill(content.ctaLabel, data),
    ctaUrl: fill(content.ctaUrl, data),
    deepLink: fill(content.deepLink, data),
  };
  const missing = [...new Set(Object.values(parts).flatMap((p) => p.missing))];
  return {
    missing,
    content: {
      ...content,
      subject: parts.subject.text,
      title: parts.title.text,
      message: parts.message.text,
      html: sanitizeRich(parts.html.text),
      ctaLabel: parts.ctaLabel.text,
      ctaUrl: parts.ctaUrl.text,
      deepLink: parts.deepLink.text,
    },
  };
}
export const sampleData = (keys: string[] = variableDefs.map((v) => v.key)) =>
  Object.fromEntries(
    variableDefs.filter((v: VariableDef) => keys.includes(v.key)).map((v) => [v.key, v.sample]),
  );
/** Links can go to http, https, mailto, tel or a path of this application. */
export const safeAction = (url: string) => !url.trim() || safeHref(url);
export function smsInfo(text: string) {
  // shortcut: any character above the basic range counts as Unicode. Upgrade when the real GSM table is needed.
  const unicode = [...text].some((c) => c.charCodeAt(0) > 126);
  const chars = [...text].length;
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  return { chars, unicode, segments: !chars ? 0 : chars <= single ? 1 : Math.ceil(chars / multi) };
}
export const maskEmail = (v: string) => {
  const [name, host] = v.split('@');
  return host ? name.slice(0, 2) + '***@' + host : '—';
};
export const maskPhone = (v: string) =>
  v.length >= 6 ? v.slice(0, 2) + '******' + v.slice(-2) : '—';

/** The rules of each channel. Only the fields that a channel shows are required for it. */
export function contentIssues(channelList: readonly NotificationChannel[], c: NotificationContent) {
  const issues: string[] = [];
  const has = (v: string) => v.trim().length > 0;
  if (channelList.includes('Email')) {
    if (!has(c.subject)) issues.push('Email needs a subject.');
    if (!has(c.html) && !has(c.message)) issues.push('Email needs a body.');
  }
  if (channelList.includes('In-App') || channelList.includes('Push')) {
    if (!has(c.title)) issues.push('In-App and Push need a title.');
    if (!has(c.message)) issues.push('In-App and Push need a message.');
  }
  if (channelList.includes('Push')) {
    if (c.title.length > 65) issues.push('A push title can have up to 65 characters.');
    if (c.message.length > 240) issues.push('A push message can have up to 240 characters.');
  }
  if (channelList.includes('SMS')) {
    if (!has(c.message)) issues.push('SMS needs a message.');
    if (smsInfo(c.message).segments > 6) issues.push('An SMS can have up to 6 segments.');
  }
  if (channelList.includes('WhatsApp')) {
    if (!has(c.message)) issues.push('WhatsApp needs a message.');
    if (c.message.length > 1024) issues.push('A WhatsApp message can have up to 1024 characters.');
  }
  if (has(c.ctaLabel) !== has(c.ctaUrl) && !has(c.deepLink))
    issues.push('Enter both the button label and the link, or neither.');
  if (!safeAction(c.ctaUrl))
    issues.push('The action link must use http, https, mailto, tel or a path.');
  if (
    has(c.deepLink) &&
    !/^[a-z][a-z0-9+.-]*:\/\/[\w./-]*$/i.test(c.deepLink.trim()) &&
    !safeAction(c.deepLink)
  )
    issues.push('The deep link is not valid.');
  if (
    has(c.image) &&
    !/^(https?:\/\/|\/)[^\s"'<>]+\.(png|jpe?g|webp|gif)(\?[^\s]*)?$/i.test(c.image.trim()) &&
    !c.image.startsWith('product-media:')
  )
    issues.push('The image must be a link or file path to a PNG, JPG, WebP or GIF picture.');
  return issues;
}
export const emptyContent: NotificationContent = {
  subject: '',
  title: '',
  message: '',
  html: '',
  image: '',
  ctaLabel: '',
  ctaUrl: '',
  deepLink: '',
};
export { sanitizeRich };
const nameVars = {
  Customer: 'customerName',
  Seller: 'sellerName',
  'Delivery Agent': 'deliveryAgentName',
  Admin: '',
} as const;
/** Variables that a notification without an event can fill for this audience. */
export function manualVariables(a: { mode: string; recipientType: keyof typeof nameVars }) {
  const types: (keyof typeof nameVars)[] =
    a.mode === 'All eligible users' || a.mode === 'Audience segment'
      ? ['Customer', 'Seller', 'Delivery Agent', 'Admin']
      : a.mode === 'Custom filters'
        ? [a.recipientType]
        : a.mode.includes('customers')
          ? ['Customer']
          : a.mode.includes('sellers')
            ? ['Seller']
            : a.mode.includes('agents')
              ? ['Delivery Agent']
              : ['Admin'];
  return ['platformName', 'supportEmail', ...types.map((t) => nameVars[t]).filter(Boolean)];
}
