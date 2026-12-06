import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface RouteSeoConfig {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  breadcrumbName?: string;
}

const ROUTE_META: Record<string, RouteSeoConfig> = {
  '/': {
    title: 'QuickFix (Novara QuickFix) — Find Verified Plumbers, Electricians, Mechanics & Artisans Worldwide',
    description:
      'Hire ID-verified plumbers, borehole drillers, electricians, carpenters, auto mechanics, painters & caterers across Ghana, Nigeria, Kenya, South Africa, UK, US, Canada & UAE with 70/30 Paystack escrow protection.',
    robots: 'index, follow',
    breadcrumbName: 'Home',
  },
  '/welcome': {
    title: 'QuickFix (Novara QuickFix) — Trusted Handymen & Verified Artisans Worldwide',
    description:
      'Find vetted plumbers, borehole drillers, electricians, carpenters, painters, cleaners & mechanics near you worldwide. Compare work showcase portfolios and book safely with 70/30 escrow.',
    robots: 'index, follow',
    breadcrumbName: 'Welcome',
  },
  '/feed': {
    title: 'Work Showcase — Real Plumbing, Borehole, Carpentry & Mechanic Projects | QuickFix',
    description:
      'Browse real photos and videos of completed plumbing, electrical, borehole drilling, painting, carpentry, and auto repair work by verified artisans worldwide.',
    robots: 'index, follow',
    breadcrumbName: 'Work Showcase',
  },
  '/search': {
    title: 'Find Verified Artisans, Plumbers, Electricians & Mechanics Worldwide | QuickFix',
    description:
      'Search ID-verified plumbers, electricians, borehole drillers, auto mechanics, carpenters, cleaners & caterers across Accra, Lagos, Nairobi, Johannesburg, London, Toronto & Dubai.',
    robots: 'index, follow',
    breadcrumbName: 'Find Fixers',
  },
  '/terms': {
    title: 'Terms & Conditions, 70/30 Escrow & Privacy Policy | QuickFix',
    description:
      'Read QuickFix terms of service, 70/30 Paystack escrow protection rules, Ghana Card KYC verification policy, and dispute resolution.',
    robots: 'index, follow',
    breadcrumbName: 'Terms & Conditions',
  },
  '/terms-and-conditions': {
    title: 'Terms & Conditions, 70/30 Escrow & Privacy Policy | QuickFix',
    description:
      'Read QuickFix terms of service, 70/30 Paystack escrow protection rules, Ghana Card KYC verification policy, and dispute resolution.',
    robots: 'index, follow',
    breadcrumbName: 'Terms & Conditions',
  },
  '/auth/signup': {
    title: 'Create Free Account — Client or Service Provider | QuickFix',
    description:
      'Sign up free on QuickFix to hire verified artisans or register your trade business with Ghana Card verification and secure escrow payouts.',
    robots: 'index, follow',
    breadcrumbName: 'Sign Up',
  },
  '/auth/login': {
    title: 'Sign In to QuickFix | Manage Bookings & Escrow',
    description:
      'Sign in to QuickFix to view quotes, direct chat messages, active 70/30 escrow bookings, and provider payouts.',
    robots: 'index, follow',
    breadcrumbName: 'Sign In',
  },
  '/home': {
    title: 'Dashboard | QuickFix',
    description: 'Manage your QuickFix service requests, bookings, and trades.',
    robots: 'noindex, nofollow',
  },
  '/bookings': {
    title: 'Bookings & Escrow | QuickFix',
    description: 'Track quotes, active 70/30 escrows, and completed service history.',
    robots: 'noindex, nofollow',
  },
  '/messages': {
    title: 'Messages | QuickFix',
    description: 'Direct chat and booking proposals on QuickFix.',
    robots: 'noindex, nofollow',
  },
  '/profile': {
    title: 'Account Settings | QuickFix',
    description: 'Manage profile, Ghana Card verification, currency, and notifications.',
    robots: 'noindex, nofollow',
  },
  '/admin': {
    title: 'Admin Control Center | QuickFix',
    description: 'QuickFix administration and verification portal.',
    robots: 'noindex, nofollow',
  },
};

function upsertMetaTag(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLdScript(id: string, data: object | null) {
  const existing = document.getElementById(id);
  if (!data) {
    existing?.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function setProviderStructuredData(provider: {
  id: string;
  businessName: string;
  name: string;
  bio: string;
  location: string;
  rating: number;
  reviewsCount: number;
  startingPrice: number;
  currency: string;
  verified: boolean;
}) {
  const origin = window.location.origin;
  const url = `${origin}/provider/${provider.id}`;
  document.title = `${provider.businessName} — ${provider.location} | QuickFix`;
  upsertMetaTag(
    'meta[name="description"]',
    { name: 'description' },
    `${provider.businessName} (${provider.location}) — ${provider.bio.slice(0, 145)}`
  );
  upsertCanonical(url);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: provider.businessName,
    description: provider.bio,
    url,
    areaServed: provider.location,
    founder: {
      '@type': 'Person',
      name: provider.name,
    },
    priceRange:
      provider.startingPrice > 0
        ? `From ${provider.currency} ${provider.startingPrice}`
        : 'Negotiable',
  };

  if (provider.reviewsCount > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: provider.rating,
      reviewCount: provider.reviewsCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  upsertJsonLdScript('quickfix-provider-jsonld', schema);
}

export function clearProviderStructuredData() {
  upsertJsonLdScript('quickfix-provider-jsonld', null);
}

export function SeoManager() {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    const isOnboarding = path.startsWith('/onboarding/');
    const isProviderDetail = path.startsWith('/provider/');

    const config: RouteSeoConfig =
      ROUTE_META[path] ||
      (isOnboarding
        ? {
            title: 'Account Onboarding | QuickFix',
            description: 'Complete your QuickFix onboarding profile.',
            robots: 'noindex, nofollow',
          }
        : isProviderDetail
          ? {
              title: 'Verified Provider Profile | QuickFix',
              description:
                'View verified trade portfolio, pricing, client ratings, and book safely with QuickFix 70/30 escrow.',
              robots: 'index, follow',
              breadcrumbName: 'Provider Profile',
            }
          : ROUTE_META['/welcome']);

    const origin = window.location.origin;
    const canonicalPath = path === '/' ? '/' : path;
    const canonicalUrl = `${origin}${canonicalPath}`;

    document.title = config.title;
    upsertMetaTag('meta[name="description"]', { name: 'description' }, config.description);
    upsertMetaTag('meta[name="robots"]', { name: 'robots' }, config.robots);
    upsertMetaTag('meta[property="og:title"]', { property: 'og:title' }, config.title);
    upsertMetaTag(
      'meta[property="og:description"]',
      { property: 'og:description' },
      config.description
    );
    upsertMetaTag('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);
    upsertMetaTag('meta[name="twitter:title"]', { name: 'twitter:title' }, config.title);
    upsertMetaTag(
      'meta[name="twitter:description"]',
      { name: 'twitter:description' },
      config.description
    );
    upsertCanonical(canonicalUrl);

    if (!isProviderDetail) {
      clearProviderStructuredData();
    }

    if (config.robots === 'index, follow' && config.breadcrumbName) {
      const items: { '@type': string; position: number; name: string; item: string }[] = [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'QuickFix',
          item: `${origin}/welcome`,
        },
      ];
      if (canonicalPath !== '/welcome') {
        items.push({
          '@type': 'ListItem',
          position: 2,
          name: config.breadcrumbName,
          item: canonicalUrl,
        });
      }
      upsertJsonLdScript('quickfix-route-jsonld', {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items,
      });
    } else {
      upsertJsonLdScript('quickfix-route-jsonld', null);
    }
  }, [location.pathname]);

  return null;
}
