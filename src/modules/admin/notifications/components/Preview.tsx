import { Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveProductImage } from '../../products/utils/product-media';
import { fillContent, sanitizeRich, sampleData, smsInfo } from '../utils/render';
import type { NotificationChannel, NotificationContent } from '../types';

const card = {
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: 12,
  background: 'var(--card)',
  maxWidth: 380,
  overflowWrap: 'anywhere',
} as const;
const safeImage = (src: string) =>
  /^(https?:\/\/|\/)[^\s"'<>]+$/i.test(src.trim()) || src.startsWith('product-media:')
    ? src.trim()
    : '';
/** A link, or a picture that was uploaded to the browser media storage. */
function Img({ src, style }: { src: string; style?: React.CSSProperties }) {
  const [url, set] = useState('');
  useEffect(() => {
    let on = true;
    resolveProductImage(src)
      .then((v) => on && set(v))
      .catch(() => on && set(''));
    return () => {
      on = false;
    };
  }, [src]);
  return url ? <img src={url} alt="" style={style} /> : null;
}
type P = { c: NotificationContent; platform: string; sender: string; footer: string };

function InApp({ c, platform }: P) {
  return (
    <div style={card} aria-label="In-app preview">
      <div className="cu-line">
        <span className="cu-pic cu-round" aria-hidden="true">
          <Bell size={16} />
        </span>
        <div>
          <strong>{c.title || 'Title'}</strong>
          <p style={{ margin: 0 }}>{c.message || 'Message'}</p>
          <small>{platform} · just now · Unread</small>
        </div>
      </div>
      {c.ctaLabel && (
        <p>
          <span className="underline">{c.ctaLabel}</span>
        </p>
      )}
    </div>
  );
}
function Email({ c, sender, footer }: P) {
  const body =
    sanitizeRich(c.html) || '<p>' + (c.message || 'Message').replace(/[<>&]/g, '') + '</p>';
  const image = safeImage(c.image);
  return (
    <div style={{ ...card, maxWidth: 520 }} aria-label="Email preview">
      <small>From: {sender}</small>
      <br />
      <strong>{c.subject || 'Subject'}</strong>
      <hr />
      <h3>{c.title || c.subject || 'Heading'}</h3>
      {image && <Img src={image} style={{ maxWidth: '100%', borderRadius: 6 }} />}
      <div dangerouslySetInnerHTML={{ __html: body }} />
      {c.ctaLabel && (
        <p>
          <span className="underline" style={{ fontWeight: 600 }}>
            {c.ctaLabel}
          </span>
        </p>
      )}
      <hr />
      <small>{footer}</small>
      <br />
      <small>To stop promotional email, use Unsubscribe in your preferences.</small>
    </div>
  );
}
function Sms({ c }: P) {
  const info = smsInfo(c.message);
  return (
    <div style={card} aria-label="SMS preview">
      <small>From: MKTPLC</small>
      <p style={{ margin: '4px 0' }}>{c.message || 'Message'}</p>
      <small>
        {info.chars} characters · {info.segments} segment{info.segments === 1 ? '' : 's'}{' '}
        {info.unicode ? '· Unicode' : ''}
      </small>
    </div>
  );
}
function Push({ c, platform }: P) {
  const image = safeImage(c.image);
  return (
    <div style={card} aria-label="Push preview">
      <small>{platform} · now</small>
      <br />
      <strong>{c.title || 'Title'}</strong>
      <p style={{ margin: 0 }}>{c.message || 'Message'}</p>
      {image && <Img src={image} style={{ maxWidth: '100%', marginTop: 6, borderRadius: 6 }} />}
      {c.ctaLabel && (
        <p>
          <span className="underline">{c.ctaLabel}</span>
        </p>
      )}
    </div>
  );
}
function WhatsApp({ c, platform }: P) {
  const image = safeImage(c.image);
  return (
    <div style={card} aria-label="WhatsApp preview">
      <small>{platform} (business)</small>
      {image && <Img src={image} style={{ maxWidth: '100%', margin: '6px 0', borderRadius: 6 }} />}
      <p style={{ whiteSpace: 'pre-wrap', margin: '4px 0' }}>{c.message || 'Message'}</p>
      {c.ctaLabel && (
        <p>
          <span className="underline">{c.ctaLabel}</span>
        </p>
      )}
    </div>
  );
}
const views: Record<NotificationChannel, (p: P) => React.JSX.Element> = {
  'In-App': InApp,
  Email,
  SMS: Sms,
  Push,
  WhatsApp,
};

/**
 * Live previews of the chosen channels. Placeholders are filled with sample values, and rich text is
 * cleaned before it is shown. Nothing is sent.
 */
export function ChannelPreviews({
  channels,
  content,
  platform = 'Commerce Admin',
  sender = 'Commerce Admin (mock)',
  footer = '',
  keys,
}: {
  channels: readonly NotificationChannel[];
  content: NotificationContent;
  platform?: string;
  sender?: string;
  footer?: string;
  keys?: string[];
}) {
  const filled = fillContent(content, sampleData(keys));
  return (
    <div className="grid gap-3">
      <p>Sample values fill the placeholders. This is a preview only.</p>
      {filled.missing.length > 0 && (
        <p role="status">
          No sample value for: {filled.missing.map((m) => '{{' + m + '}}').join(', ')}
        </p>
      )}
      <div className="cu-line" style={{ alignItems: 'flex-start' }}>
        {channels.map((ch) => {
          const View = views[ch];
          return (
            <div key={ch} className="grid gap-1">
              <strong>{ch}</strong>
              <View c={filled.content} platform={platform} sender={sender} footer={footer} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
