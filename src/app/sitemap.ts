import { MetadataRoute } from 'next';
import { COUNTRIES } from '@/config/countries.config';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://goldpriceplatform.com';
  const currentDate = new Date().toISOString();

  // Audit-verified: Only canonical URLs returning HTTP 200 are included in sitemap.
  // The root path '/' redirects to '/sa' and is therefore omitted to prevent redirect errors in search consoles.
  const routes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/${COUNTRIES.SA.slug}`,
      lastModified: currentDate,
      changeFrequency: 'hourly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/${COUNTRIES.SA.slug}/calculators`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/${COUNTRIES.SA.slug}/calculators/gold`,
      lastModified: currentDate,
      changeFrequency: 'hourly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/${COUNTRIES.SA.slug}/calculators/buy-sell`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/${COUNTRIES.SA.slug}/calculators/zakat`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/${COUNTRIES.SA.slug}/gold-price-history`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/methodology`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/disclaimer`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ];

  return routes;
}
