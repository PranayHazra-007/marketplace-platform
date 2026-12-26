import { EntryList } from '../shared/components/Listing';

export default function HeroSliders() {
  return (
    <EntryList
      kind="slider"
      section="hero-sliders"
      title="Hero sliders"
      description="Carousels built from banners. A slider reuses the banner assets, so nothing is copied."
      placeholder="Slider name"
      noun="slider"
      details={false}
      filters={{ placement: ['Homepage Hero', 'Category Page', 'Campaign Landing Page'] }}
    />
  );
}
