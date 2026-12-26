import { useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useHome } from './service';
import { Section, SectionBoundary } from './Sections';
import type { Category, Config } from '../types';
import { ErrorState, ProductSkeleton, EmptyState } from '../components/feedback';
import { useCustomer } from '../stores/customer';
import './home.css';
export default function HomePage() {
  const { config, categories } = useOutletContext<{ config: Config; categories: Category[] }>();
  const { data, isError, refetch, clear } = useHome();
  const customer = useCustomer((s) => s.session?.id);
  const seo = data?.seo;
  useEffect(() => {
    if (!seo) return;
    const title = seo.title || config.name + ' | Shop the marketplace';
    document.title = title;
    const tags = [
      ['description', seo.description],
      ['og:description', seo.description],
      ['og:title', title],
      ['og:site_name', config.name],
      ['og:type', 'website'],
      ['og:url', seo.canonical],
      ['og:image', seo.image],
    ].flatMap(([name, value]) => {
      if (!name || !value) return [];
      const tag = document.createElement('meta');
      tag.setAttribute(name.startsWith('og:') ? 'property' : 'name', name);
      tag.content = value;
      document.head.append(tag);
      return [tag];
    });
    const canonical = document.createElement('link');
    if (seo.canonical) {
      canonical.rel = 'canonical';
      canonical.href = seo.canonical;
      document.head.append(canonical);
    }
    return () => {
      tags.forEach((t) => t.remove());
      canonical.remove();
    };
  }, [seo, config.name]);
  if (!data && isError) return <ErrorState retry={() => refetch()} />;
  if (!data)
    return (
      <div aria-busy="true" aria-label="Loading homepage" className="hp-loading">
        <div />
        {['Categories', 'Products', 'Brands', 'Stores', 'Banners'].map((x) => (
          <div className="sf-grid" key={x} aria-label={x}>
            {[1, 2, 3, 4].map((i) => (
              <ProductSkeleton key={i} />
            ))}
          </div>
        ))}
      </div>
    );
  return (
    <div className="hp-home">
      <h1 className="sr-only">{config.name} marketplace</h1>
      {!data.sections.length && <EmptyState message="No collections are currently available." />}
      {data.sections.map((b) => (
        <SectionBoundary key={b.id + (customer || 'guest')} retry={() => refetch()}>
          <Section
            block={b}
            categories={categories}
            config={config}
            clear={clear}
            retry={() => refetch()}
          />
        </SectionBoundary>
      ))}
    </div>
  );
}
