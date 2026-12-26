import { EntryList } from '../shared/components/Listing';
import { promoKinds } from '../shared/types/domain';

export default function PromotionalSections() {
  return (
    <EntryList
      kind="promo-section"
      section="promotional-sections"
      title="Promotional sections"
      description="Offer sections tied to Coupons & Discounts. CMS dates only hide content: the promotion engine decides whether an offer is valid."
      placeholder="Section name"
      noun="promotional section"
      details={false}
      filters={{ type: promoKinds }}
    />
  );
}
