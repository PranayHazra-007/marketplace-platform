import { Photo } from '../../customers/shared/UI';
import { money } from '../../orders/shared/domain';
import { Breakdown } from '../../payments/shared/UI';
import type { Evaluation } from './engine/evaluate';
import { AppliedList, Block } from './UI';

/** The result of one evaluation. The simulator, the editor preview and checkout all show this. */
export function EvaluationView({
  e,
  carrier,
  compare = true,
}: {
  e: Evaluation;
  carrier?: number;
  compare?: boolean;
}) {
  const before = e.subtotal + e.shipping;
  return (
    <>
      <Block title="Prices">
        <div className="cu-scroll" role="region" tabIndex={0} aria-label="Prices table">
          <table>
            <thead>
              <tr>
                {[
                  'Product',
                  'Quantity',
                  'Original price',
                  'Original value',
                  'Discount',
                  'Shipping discount',
                  'Final value',
                  'Applied',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {e.lines.map((l) => (
                <tr key={l.key}>
                  <td>
                    <span className="cu-cell">
                      <Photo
                        row={{
                          id: l.skuId,
                          image: l.image,
                          index: l.index,
                          values: { Product: l.name },
                        }}
                      />
                      {l.name} · {l.sku}
                    </span>
                  </td>
                  <td>{l.quantity}</td>
                  <td>{money(l.price)}</td>
                  <td>{money(l.gross)}</td>
                  <td>−{money(l.discount)}</td>
                  <td>−{money(l.shippingDiscount)}</td>
                  <td>{money(l.gross - l.discount)}</td>
                  <td>{l.offers.map((o) => o.code || o.name).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>
      <div className="cu-pair">
        <Block title="Promotions">
          <AppliedList applied={e.applied} rejected={e.rejected} />
          {e.decisions.map((d) => (
            <p key={d}>{d}</p>
          ))}
        </Block>
        <Breakdown
          title={compare ? 'Before and after' : 'Totals'}
          data={{
            ...(compare ? { 'Total without promotions': money(before) } : {}),
            Subtotal: money(e.subtotal),
            'Item discounts': '−' + money(e.discount),
            'Shipping charge': money(e.shipping),
            'Shipping discount': '−' + money(e.shippingDiscount),
            ...(carrier !== undefined ? { 'Carrier cost (not changed)': money(carrier) } : {}),
            'Platform-funded': money(e.platform),
            'Seller-funded': money(e.seller),
            Total: money(e.total),
            ...(compare ? { 'Customer saves': money(before - e.total) } : {}),
          }}
        />
      </div>
      {e.sellers.length > 0 && (
        <Block title="Seller-wise allocation">
          <div
            className="cu-scroll"
            role="region"
            tabIndex={0}
            aria-label="Seller allocation table"
          >
            <table>
              <thead>
                <tr>
                  {[
                    'Seller',
                    'Goods',
                    'Item discount',
                    'Shipping discount',
                    'Platform pays',
                    'Seller pays',
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {e.sellers.map((s) => (
                  <tr key={s.sellerId || 'platform'}>
                    <td>{s.store}</td>
                    <td>{money(s.gross)}</td>
                    <td>{money(s.discount)}</td>
                    <td>{money(s.shipping)}</td>
                    <td>{money(s.platform)}</td>
                    <td>{money(s.seller)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Block>
      )}
    </>
  );
}
