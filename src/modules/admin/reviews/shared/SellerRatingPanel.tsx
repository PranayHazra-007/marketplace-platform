import { Panel, Wait } from '../../customers/shared/UI';
import { ReviewsPanel } from './ReviewsPanel';
import { useSellerSummary } from './service';
import { Facts, Go, RatingBars } from './UI';

/** Seller rating on the seller page. Product ratings and seller ratings stay separate. */
export function SellerRatingPanel({ sellerId }: { sellerId: string }) {
  const q = useSellerSummary(sellerId);
  if (!q.data) return <Wait query={q} />;
  const d = q.data;
  const show = (v: number | null) => (v === null ? 'No ratings yet' : v + ' / 5');
  return (
    <>
      <Panel title="Seller ratings">
        <RatingBars summary={d.summary} />
        <Facts
          data={{
            Communication: show(d.communication),
            Fulfillment: show(d.fulfillment),
            'Product accuracy': show(d.accuracy),
            'Service quality': show(d.service),
            'Published product reviews': d.productReviews.count,
            'Product review average': show(d.productReviews.rounded),
            'Seller reply rate': d.replyRate === null ? 'No data' : d.replyRate + '%',
            'Reviews without a reply': d.unanswered,
          }}
        />
        <p>
          A seller rating is feedback about one seller order. It is not the average of product
          ratings. No account change follows from a rating.
        </p>
        <div className="cu-line">
          <Go to={'sellers?sellerId=' + sellerId}>Seller ratings</Go>
          <Go to={'products?sellerId=' + sellerId}>Product reviews</Go>
          <Go to={'replies?unanswered=Yes&sellerId=' + sellerId}>Unanswered reviews</Go>
        </div>
      </Panel>
      <ReviewsPanel filter={{ sellerId }} title="Recent product reviews" />
    </>
  );
}
