import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Panel, Photo } from '../../customers/shared/UI';
import { badge, when } from '../../payments/shared/format';
import { Records } from '../../payments/shared/UI';
import { Product } from '../../returns-refunds/shared/UI';
import { Tabs } from '../../shipping/shared/UI';
import { asks } from './asks';
import { root, stars, type ReviewDetail } from './domain';
import { useReviewsConfig } from './service';
import { Facts, Go, MediaThumb, RatingBars, Stars } from './UI';
import { useAsk } from './use-ask';

const detailed = (v: number | null) => (v === null ? 'Not rated' : <Stars value={v} />);
const yes = (v: boolean | null) => (v === null ? 'No answer' : v ? 'Yes' : 'No');

/** Everything about one review, rating or feedback. Used by every details page. */
export function ReviewView({ d }: { d: ReviewDetail }) {
  const r = d.review;
  const [params, set] = useSearchParams();
  const { ask, dialog } = useAsk();
  const config = useReviewsConfig();
  const product = r.kind === 'product';
  const names = [
    'Review Overview',
    ...(product ? ['Media'] : []),
    ...(r.kind !== 'delivery' ? ['Replies'] : []),
    'Reports',
    'Moderation History',
    ...(product ? ['Revision History'] : []),
    'Activity Timeline',
  ];
  const fallback = d.focus
    ? { report: 'Reports', media: 'Media', reply: 'Replies' }[d.focus.type]
    : names[0];
  const tab = names.find((n) => n === params.get('tab')) ?? fallback;
  const shown = product && r.pending ? 'Pending Review' : r.moderation;
  const can = d.can;
  const verified = r.verified ? 'Verified purchase' : 'Not verified';
  return (
    <>
      <Panel title={r.id}>
        <div className="cu-line">
          <Stars value={r.rating} label="Overall rating" />
          <span>{badge(r.verified ? 'Verified' : 'Unverified')}</span>
          {badge(shown)}
          {badge(r.visibility)}
          <span>Submitted {when(r.submittedAt)}</span>
          <span>{r.origin === 'Demo' ? 'Demonstration data' : 'Mock submission'}</span>
        </div>
        <div className="cu-line">
          {can.review && <Button permission="reviews.update" onClick={() => ask(asks.review(r.id))}>Start review</Button>}
          {can.approve && (
            <Button permission="reviews.approve" onClick={() => ask(asks.approve(r.id))}>
              {product && r.pending ? 'Approve edit' : 'Approve'}
            </Button>
          )}
          {can.reject && (
            <Button permission="reviews.reject" variant="outline" onClick={() => ask(asks.reject(r.id))}>
              {product && r.pending ? 'Reject edit' : 'Reject'}
            </Button>
          )}
          {can.escalate && (
            <Button permission="reviews.update" variant="outline" onClick={() => ask(asks.escalate(r.id))}>
              Escalate
            </Button>
          )}
          {can.requestInfo && (
            <Button permission="reviews.update" variant="outline" onClick={() => ask(asks.requestInfo(r.id))}>
              Request information
            </Button>
          )}
          {can.hide && (
            <Button variant="outline" onClick={() => ask(asks.hide(r.id))}>
              Hide
            </Button>
          )}
          {can.restore && (
            <Button permission="reviews.update" variant="outline" onClick={() => ask(asks.restore(r.id))}>
              Restore
            </Button>
          )}
          {can.archive && (
            <Button permission="reviews.update" variant="outline" onClick={() => ask(asks.archive(r.id))}>
              Archive
            </Button>
          )}
          <Button permission="reviews.update" variant="outline" onClick={() => ask(asks.note(r.id))}>
            Add internal note
          </Button>
          <Button permission="reviews.update" variant="outline" onClick={() => ask(asks.report(r.id))}>
            Record report
          </Button>
        </div>
      </Panel>
      {d.focus && <FocusPanel d={d} />}
      <div className="cu-pair">
        <Panel title="Customer">
          <div className="cu-line">
            <Photo row={{ id: r.customerId, values: { Customer: r.customer } }} />
            <strong>{r.customer}</strong>
          </div>
          <Facts
            data={{
              Code: r.code,
              'Reviews and ratings': d.customerHistory.total,
              Published: d.customerHistory.published,
              'With reports': d.customerHistory.reported,
              Purchase: r.orderId,
            }}
          />
          <Go to={'/admin/customers/list/' + r.customerId}>Customer profile</Go>
        </Panel>
        <Panel title={product ? 'Product' : r.kind === 'seller' ? 'Seller' : 'Delivery'}>
          {r.kind === 'product' && (
            <>
              <Product
                item={{
                  name: r.productName,
                  sku: r.sku,
                  variant: r.variant,
                  image: r.image,
                  index: r.index,
                  productId: r.productId,
                }}
              />
              <Facts
                data={{
                  SKU: r.sku,
                  Variant: r.variant || 'Default',
                  Category: r.category,
                  Brand: r.brand,
                  Seller: r.store,
                }}
              />
              <div className="cu-line">
                <Go to={'/admin/products/' + r.productId}>Product details</Go>
                <Go to={'/admin/sellers/list/' + r.sellerId}>Seller profile</Go>
              </div>
            </>
          )}
          {r.kind === 'seller' && (
            <>
              <Facts data={{ Store: r.store, 'Seller order': r.sellerOrderId, Order: r.orderId }} />
              <Go to={'/admin/sellers/list/' + r.sellerId}>Seller profile</Go>
            </>
          )}
          {r.kind === 'delivery' && (
            <>
              <Facts
                data={{
                  Shipment: r.shipmentId,
                  Partner: r.partner,
                  'Delivery agent': r.agent || 'Carrier delivery (no agent is rated)',
                  Order: r.orderId,
                }}
              />
              <Go to={'/admin/shipping/shipments/' + r.shipmentId}>Shipment details</Go>
            </>
          )}
        </Panel>
      </div>
      <Tabs label="Review sections" names={names} value={tab} set={(name) => set({ tab: name })} />
      {tab === 'Review Overview' && (
        <>
          <Panel title={r.title}>
            <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.text}</p>
            {product && r.infoRequested && (
              <p role="status">Information requested: {r.infoRequested}</p>
            )}
            <Facts
              data={
                r.kind === 'product'
                  ? {
                      Overall: <Stars value={r.rating} />,
                      'Product quality': detailed(r.quality),
                      'Value for money': detailed(r.value),
                      'Accuracy of description': detailed(r.accuracy),
                      'Fit or size': r.fit || 'Not applicable',
                      'Would recommend': yes(r.recommend),
                      'Helpful votes': d.votes.helpful,
                    }
                  : r.kind === 'seller'
                    ? {
                        Overall: <Stars value={r.rating} />,
                        Communication: detailed(r.communication),
                        Fulfillment: detailed(r.fulfillment),
                        'Product accuracy': detailed(r.accuracy),
                        'Service quality': detailed(r.service),
                      }
                    : {
                        Overall: <Stars value={r.rating} />,
                        Timeliness: detailed(r.timeliness),
                        'Package handling': detailed(r.handling),
                        'Delivery experience': detailed(r.experience),
                        Tags: r.tags.join(', ') || 'None',
                      }
              }
            />
            {product && r.revisions.length > 1 && (
              <p>This review was edited. Open Revision History for earlier versions.</p>
            )}
            {r.incentivized && (
              <p role="status">
                Incentivized review. A participation reward was recorded. It does not depend on the
                rating.
              </p>
            )}
          </Panel>
          {product && r.pending && (
            <Panel title="Edited version waiting for moderation">
              <p>The approved version above stays public until this edit is approved.</p>
              <Facts
                data={{
                  Rating: <Stars value={r.pending.rating} />,
                  Title: r.pending.title,
                  Text: r.pending.text,
                  Submitted: when(r.pending.at),
                }}
              />
            </Panel>
          )}
          <Panel title="Order verification">
            <Facts
              data={{
                'Original order': (
                  <Link className="underline" to={'/admin/orders/list/' + d.order.id}>
                    {d.order.id}
                  </Link>
                ),
                [r.kind === 'product'
                  ? 'Order item'
                  : r.kind === 'seller'
                    ? 'Seller order'
                    : 'Shipment']: d.order.itemRef,
                'Delivery date': d.order.deliveredAt ? when(d.order.deliveredAt) : 'Not recorded',
                'Eligible purchase': r.verified ? 'Yes' : 'No',
                'Current verification': verified,
                Result: d.order.result,
              }}
            />
          </Panel>
          {r.kind === 'product' && d.summary && (
            <Panel title="Published rating of this product">
              <RatingBars summary={d.summary} precision={d.settings.precision} />
            </Panel>
          )}
          {product && (
            <Panel
              title={
                'Helpful votes · ' +
                d.votes.helpful +
                ' helpful, ' +
                d.votes.notHelpful +
                ' not helpful'
              }
            >
              <p>Votes never count as rating points. These are mock votes for development.</p>
              <Records
                empty="No votes yet."
                columns={['Customer', 'Vote', 'Date']}
                rows={d.votes.rows.map((v) => ({
                  id: v.id,
                  cells: [
                    config.data?.customers.find((c) => c.id === v.customerId)?.name ?? v.customerId,
                    v.type,
                    when(v.updatedAt),
                  ],
                }))}
              />
              <Button permission="reviews.manage"
                variant="outline"
                onClick={() =>
                  ask(
                    asks.vote(
                      r.id,
                      config.data?.customers.filter((c) => c.id !== r.customerId) ?? [],
                    ),
                  )
                }
              >
                Add mock vote
              </Button>
            </Panel>
          )}
          <Panel title="Internal notes · administrators only">
            <Records
              empty="No notes."
              columns={['Note', 'By', 'Date']}
              rows={r.notes.map((n) => ({ id: n.id, cells: [n.content, n.by, when(n.at)] }))}
            />
          </Panel>
        </>
      )}
      {tab === 'Media' && (
        <Panel title="Customer media">
          <p>
            Hiding a file never changes the review. A file shows publicly only while the review is
            public and the file is approved.
          </p>
          {!d.media.length && <p>No media attached.</p>}
          <div className="cu-line" style={{ alignItems: 'flex-start' }}>
            {d.media.map((m) => (
              <div key={m.id} className="grid gap-1" style={{ width: 180 }}>
                <MediaThumb media={m} large />
                <small>{m.name}</small>
                <span>
                  {badge(m.moderation)} {badge(m.visibility)}
                </span>
                {m.synthetic && <small>Demonstration image</small>}
                <div className="cu-line">
                  {m.moderation !== 'Approved' && (
                    <Button permission="reviews.approve" size="sm" onClick={() => ask(asks.media(m.id, 'approve'))}>
                      Approve
                    </Button>
                  )}
                  {m.visibility === 'Published' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => ask(asks.media(m.id, 'hide'))}
                    >
                      Hide
                    </Button>
                  )}
                  {m.visibility === 'Hidden' && m.moderation === 'Approved' && (
                    <Button permission="reviews.update"
                      size="sm"
                      variant="outline"
                      onClick={() => ask(asks.media(m.id, 'restore'))}
                    >
                      Restore
                    </Button>
                  )}
                  <Go to={'media/' + m.id}>Details</Go>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {tab === 'Replies' && (
        <Panel title="Replies">
          <div className="cu-line">
            {can.reply && d.settings.adminReplies && (
              <Button permission="reviews.update" onClick={() => ask(asks.adminReply(r.id))}>Reply as administrator</Button>
            )}
            {can.reply && d.settings.sellerReplies && (
              <Button permission="reviews.update" variant="outline" onClick={() => ask(asks.sellerReply(r.id, r.sellerId))}>
                Mock seller reply
              </Button>
            )}
          </div>
          {!can.reply && <p>Replies open after the review is approved and public.</p>}
          {!d.replies.length && <p>No replies yet.</p>}
          {d.replies.map((p) => (
            <article key={p.id} className="border-l-2 pl-4 py-2 break-words">
              <strong>{p.authorName}</strong> · {p.author} · {badge(p.status)}
              <p style={{ whiteSpace: 'pre-wrap' }}>{p.message}</p>
              <small>
                {p.id} · {when(p.updatedAt)}
                {p.reason ? ' · ' + p.reason : ''}
              </small>
              <div className="cu-line">
                <Go to={'replies/' + p.id}>Reply details</Go>
                {p.status === 'Draft' && (
                  <Button permission="reviews.update"
                    size="sm"
                    onClick={() => ask(asks.replyOp(p.id, 'publish', 'Publish reply'))}
                  >
                    Publish
                  </Button>
                )}
                {p.status === 'Pending Moderation' && (
                  <Button permission="reviews.approve"
                    size="sm"
                    onClick={() => ask(asks.replyOp(p.id, 'approve', 'Approve reply'))}
                  >
                    Approve
                  </Button>
                )}
                {p.status === 'Pending Moderation' && (
                  <Button permission="reviews.reject"
                    size="sm"
                    variant="outline"
                    onClick={() => ask(asks.replyOp(p.id, 'reject', 'Reject reply', true))}
                  >
                    Reject
                  </Button>
                )}
                {p.status === 'Published' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => ask(asks.replyOp(p.id, 'hide', 'Hide reply', true))}
                  >
                    Hide
                  </Button>
                )}
                {p.status === 'Hidden' && p.moderation !== 'Rejected' && (
                  <Button permission="reviews.update"
                    size="sm"
                    variant="outline"
                    onClick={() => ask(asks.replyOp(p.id, 'restore', 'Restore reply'))}
                  >
                    Restore
                  </Button>
                )}
                {['Draft', 'Published', 'Pending Moderation'].includes(p.status) &&
                  d.settings.allowReplyEditing && (
                    <Button permission="reviews.update"
                      size="sm"
                      variant="outline"
                      onClick={() => ask(asks.replyEdit(p.id, p.message))}
                    >
                      Edit
                    </Button>
                  )}
              </div>
            </article>
          ))}
        </Panel>
      )}
      {tab === 'Reports' && (
        <Panel title="Reports on this record">
          <p>A report is an allegation. The number of reports does not prove a violation.</p>
          <Records
            empty="No reports."
            columns={['Report', 'Reason', 'Severity', 'Reporter', 'Status', 'Moderator', 'Created']}
            rows={d.reports.map((p) => ({
              id: p.id,
              cells: [
                <Go key="l" to={'reported/' + p.id}>
                  {p.id}
                </Go>,
                p.reason,
                badge(p.severity),
                p.reporterRef,
                badge(p.status),
                p.moderator || 'Unassigned',
                when(p.createdAt),
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Moderation History' && (
        <Panel title="Moderation history">
          <Records
            empty="No decisions yet."
            columns={['Decision', 'From', 'To', 'Reason', 'Note', 'By', 'Date']}
            rows={d.decisions.map((x) => ({
              id: x.id,
              cells: [x.action, x.from, x.to, x.reason || '—', x.note || '—', x.by, when(x.at)],
            }))}
          />
        </Panel>
      )}
      {tab === 'Revision History' && r.kind === 'product' && (
        <Panel title="Revision history">
          <p>
            The first version is the original submission. Administrators never edit a customer's
            rating or text.
          </p>
          <Records
            columns={['Version', 'Status', 'By', 'Rating', 'Title', 'Text', 'Date']}
            rows={r.revisions.map((v) => ({
              id: String(v.n),
              cells: [
                'v' + v.n,
                badge(
                  v.status === 'Awaiting moderation'
                    ? 'Pending Review'
                    : v.status === 'Replaced'
                      ? 'Archived'
                      : v.status === 'Original'
                        ? 'Under Review'
                        : v.status,
                ),
                v.by,
                stars(v.rating),
                v.title,
                v.text,
                when(v.at),
              ],
            }))}
          />
        </Panel>
      )}
      {tab === 'Activity Timeline' && (
        <Panel title="Activity timeline">
          {!d.activity.length && <p>No activity recorded.</p>}
          {d.activity.map((e) => (
            <article key={e.id} className="border-l-2 pl-4 py-2 break-words">
              <strong>{e.type}</strong>
              <p>
                {e.description}{' '}
                {e.previous && e.next && e.previous !== e.next ? e.previous + ' → ' + e.next : ''}
              </p>
              <small>
                {when(e.date)} · {e.by} · {e.reference}
              </small>
            </article>
          ))}
          <p>
            This history is stored in the browser for the demonstration. It is not a tamper-proof
            audit log.
          </p>
        </Panel>
      )}
      {dialog}
    </>
  );
}

/** The report, file or reply that the page was opened for. */
function FocusPanel({ d }: { d: ReviewDetail }) {
  const { ask, dialog } = useAsk();
  const f = d.focus!;
  if (f.type === 'report') {
    const p = d.reports.find((x) => x.id === f.id);
    if (!p) return null;
    return (
      <Panel title={'Report ' + p.id}>
        <div className="cu-line">
          {badge(p.status)}
          {badge(p.severity)}
          <span>{p.reason}</span>
        </div>
        <Facts
          data={{
            Reporter: p.reporterType + ' · ' + p.reporterRef,
            Description: p.description,
            Evidence: p.evidence.join(', ') || 'None attached',
            Moderator: p.moderator || 'Unassigned',
            Outcome: p.outcome || 'Open',
            Resolution: p.resolution || '—',
            'Support case':
              p.supportCase || 'None. Customer Support will use this reference later.',
            Created: when(p.createdAt),
            Resolved: p.resolvedAt ? when(p.resolvedAt) : '—',
          }}
        />
        <div className="cu-line">
          {(p.status === 'Open' || p.status === 'Under Review') && (
            <Button permission="reviews.update"
              variant="outline"
              onClick={() => ask(asks.step(p.id, 'assign', 'Assign moderator for'))}
            >
              Assign moderator
            </Button>
          )}
          {p.status === 'Open' && (
            <Button permission="reviews.update" onClick={() => ask(asks.step(p.id, 'investigate', 'Start investigation of'))}>
              Start investigation
            </Button>
          )}
          {(p.status === 'Open' || p.status === 'Under Review') && (
            <Button permission="reviews.update" onClick={() => ask(asks.resolve(p.id))}>Resolve</Button>
          )}
          {(p.status === 'Open' || p.status === 'Under Review') && (
            <Button permission="reviews.update"
              variant="outline"
              onClick={() => ask(asks.step(p.id, 'dismiss', 'Dismiss report'))}
            >
              Dismiss
            </Button>
          )}
          {(p.status === 'Resolved' || p.status === 'Dismissed') && (
            <Button permission="reviews.update"
              variant="outline"
              onClick={() => ask(asks.step(p.id, 'reopen', 'Reopen report'))}
            >
              Reopen
            </Button>
          )}
        </div>
        <Records
          empty="No history."
          columns={['Status', 'By', 'Note', 'Date']}
          rows={p.history.map((h, i) => ({
            id: String(i),
            cells: [badge(h.status), h.by, h.note || '—', when(h.at)],
          }))}
        />
        {dialog}
      </Panel>
    );
  }
  if (f.type === 'media') {
    const m = d.media.find((x) => x.id === f.id);
    if (!m) return null;
    return (
      <Panel title={'Media ' + m.id}>
        <MediaThumb media={m} large />
        <Facts
          data={{
            File: m.name,
            Type: m.type,
            Size: Math.round(m.size / 1024) + ' KB',
            Description: m.description || '—',
            Moderation: badge(m.moderation),
            Visibility: badge(m.visibility),
            Reason: m.reason || '—',
            Uploaded: when(m.uploadedAt),
            Source: m.synthetic ? 'Demonstration image' : 'Uploaded in this browser',
          }}
        />
        <div className="cu-line">
          {m.moderation !== 'Approved' && (
            <Button permission="reviews.approve" onClick={() => ask(asks.media(m.id, 'approve'))}>Approve</Button>
          )}
          {m.visibility === 'Published' && (
            <Button variant="outline" onClick={() => ask(asks.media(m.id, 'hide'))}>
              Hide
            </Button>
          )}
          {m.visibility === 'Hidden' && m.moderation === 'Approved' && (
            <Button permission="reviews.update" variant="outline" onClick={() => ask(asks.media(m.id, 'restore'))}>
              Restore
            </Button>
          )}
        </div>
        {dialog}
      </Panel>
    );
  }
  const p = d.replies.find((x) => x.id === f.id);
  if (!p) return null;
  return (
    <Panel title={'Reply ' + p.id}>
      <div className="cu-line">
        {badge(p.status)}
        <span>
          {p.authorName} · {p.author}
        </span>
      </div>
      <p style={{ whiteSpace: 'pre-wrap' }}>{p.message}</p>
      <Records
        columns={['Version', 'By', 'Message', 'Date']}
        rows={p.revisions.map((v, i) => ({
          id: String(i),
          cells: ['v' + (i + 1), v.by, v.message, when(v.at)],
        }))}
      />
      <p>
        <Link className="underline" to={root + 'replies'}>
          All replies
        </Link>
      </p>
    </Panel>
  );
}
