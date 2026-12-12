import type { Product, ProductReview } from '../types/commerce';

const DEFAULT_OG_IMAGE = '/kira-mobile-logo.png';

export interface SeoConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  ogType?: 'website' | 'product';
  image?: string;
  noIndex?: boolean;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applySearchConsoleVerification(rawToken: string | undefined | null): void {
  const token = (rawToken || '').trim();
  const existing = document.querySelector('meta[name="google-site-verification"]');
  if (!token) {
    if (existing) existing.remove();
    return;
  }
  // Support either full meta tag paste or raw verification content token
  const match = token.match(/content=["']([^"']+)["']/i);
  const cleanCode = match ? match[1].trim() : token;
  if (cleanCode) {
    setMetaTag('name', 'google-site-verification', cleanCode);
  }
}

export function applyPageSeo(config: SeoConfig): void {
  const siteBase = (import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin;
  const cleanPath = config.canonicalPath || window.location.pathname;
  const canonicalUrl = `${siteBase.replace(/\/+$/, '')}${cleanPath}`;

  document.title = config.title;
  setMetaTag('name', 'description', config.description);
  setMetaTag('name', 'robots', config.noIndex ? 'noindex, nofollow' : 'index, follow');
  setMetaTag('property', 'og:title', config.title);
  setMetaTag('property', 'og:description', config.description);
  setMetaTag('property', 'og:type', config.ogType || 'website');
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('name', 'twitter:title', config.title);
  setMetaTag('name', 'twitter:description', config.description);

  const resolvedImg = config.image || DEFAULT_OG_IMAGE;
  const absImg = resolvedImg.startsWith('http')
    ? resolvedImg
    : `${window.location.origin}${resolvedImg}`;
  setMetaTag('property', 'og:image', absImg);
  setMetaTag('name', 'twitter:image', absImg);

  let linkEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!linkEl) {
    linkEl = document.createElement('link');
    linkEl.setAttribute('rel', 'canonical');
    document.head.appendChild(linkEl);
  }
  linkEl.setAttribute('href', canonicalUrl);

  const existingScript = document.getElementById('kira-structured-data');
  if (existingScript) existingScript.remove();

  if (config.jsonLd) {
    const script = document.createElement('script');
    script.id = 'kira-structured-data';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(config.jsonLd);
    document.head.appendChild(script);
  }
}

export function buildOrganizationJsonLd(siteUrl: string): Record<string, unknown> {
  const cleanSite = siteUrl.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${cleanSite}/#organization`,
        name: 'Kira Secret Skincare',
        url: cleanSite,
        logo: `${cleanSite}/pwa-512x512.png`,
        sameAs: [],
      },
      {
        '@type': 'WebSite',
        '@id': `${cleanSite}/#website`,
        url: cleanSite,
        name: 'Kira Secret Skincare',
        publisher: {
          '@id': `${cleanSite}/#organization`,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${cleanSite}/search?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function buildProductJsonLd(
  product: Product,
  siteUrl: string,
  reviews: ProductReview[] = []
): Array<Record<string, unknown>> {
  const cleanSite = siteUrl.replace(/\/+$/, '');
  const url = `${cleanSite}/product/${product.slug}`;
  const publishedReviews = reviews.slice(0, 10).map((rev) => ({
    '@type': 'Review',
    reviewRating: {
      '@type': 'Rating',
      ratingValue: rev.rating,
      bestRating: 5,
      worstRating: 1,
    },
    author: {
      '@type': 'Person',
      name: rev.reviewer,
    },
    datePublished: rev.date_created,
    reviewBody: rev.review,
  }));

  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku: product.sku,
      image: product.images.map((i) => i.src),
      description: product.short_description,
      brand: {
        '@type': 'Brand',
        name: 'Kira Secret Skincare',
      },
      offers: {
        '@type': 'Offer',
        url,
        priceCurrency: 'NGN',
        price: product.price,
        availability:
          product.stock_status === 'instock'
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        seller: {
          '@type': 'Organization',
          name: 'Kira Secret Skincare',
        },
      },
      ...(product.rating_count > 0 || reviews.length > 0
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue:
                Number(product.average_rating) > 0
                  ? product.average_rating
                  : (
                      reviews.reduce((sum, r) => sum + r.rating, 0) /
                      Math.max(1, reviews.length)
                    ).toFixed(1),
              reviewCount: Math.max(product.rating_count, reviews.length),
            },
          }
        : {}),
      ...(publishedReviews.length > 0 ? { review: publishedReviews } : {}),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: cleanSite },
        { '@type': 'ListItem', position: 2, name: 'Shop', item: `${cleanSite}/shop` },
        { '@type': 'ListItem', position: 3, name: product.name, item: url },
      ],
    },
  ];
}

export function buildFaqJsonLd(
  items: Array<{ q: string; a: string }>
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };
}

export function buildCollectionJsonLd(
  name: string,
  description: string,
  canonicalPath: string,
  siteUrl: string,
  products: Product[]
): Record<string, unknown> {
  const cleanSite = siteUrl.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url: `${cleanSite}${canonicalPath}`,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: products.length,
      itemListElement: products.slice(0, 16).map((p, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${cleanSite}/product/${p.slug}`,
        name: p.name,
      })),
    },
  };
}
