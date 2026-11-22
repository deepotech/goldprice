import { MetadataRoute } from 'next';
import { COUNTRIES } from '@/config/countries.config';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://goldpriceplatform.com';
  const currentDate = new Date().toISOString();

  // In Phase 1 MVP, generate only verified and active launch routes
  const routes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: currentDate,
      changeFrequency: 'always',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/${COUNTRIES.SA.slug}`,
      lastModified: currentDate,
      changeFrequency: 'always',
      priority: 0.9,
    },
  ];

  return routes;
}
