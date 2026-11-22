import React from 'react';

export function OrganizationJsonLd() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'منصة أسعار الذهب',
    url: 'https://goldpriceplatform.com',
    logo: 'https://goldpriceplatform.com/logo.png',
    description: 'المنصة الرقمية العربية المتخصصة في أسعار الذهب والمعادن الثمينة وحاسبات الزكاة والضرائب.',
    sameAs: [],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

export function WebSiteJsonLd() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'منصة أسعار الذهب',
    url: 'https://goldpriceplatform.com',
    inLanguage: 'ar-SA',
    potentialAction: {
      '@type': 'SearchAction',
      target: 'https://goldpriceplatform.com/sa/search?q={search_term_string}',
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
